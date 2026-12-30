import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function respond(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return respond({ error: "Method not allowed." }, 405);

  try {
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!token) return respond({ error: "Please sign in before submitting a complaint." }, 401);
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) return respond({ error: "Server configuration is incomplete." }, 500);

    const admin = createClient(url, serviceKey);
    const { data: { user }, error: authError } = await admin.auth.getUser(token);
    if (authError || !user) return respond({ error: "Your session is invalid. Please sign in again." }, 401);

    const body = await req.json();
    const title = String(body.title ?? "").trim();
    const description = String(body.description ?? "").trim();
    const category = String(body.category ?? "").trim();
    const latitude = Number(body.latitude);
    const longitude = Number(body.longitude);
    if (!title || !description || !category) return respond({ error: "Title, description and category are required." }, 400);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      return respond({ error: "A valid GPS location is required." }, 400);
    }

    const geoResponse = await fetch(
      "https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=" +
      encodeURIComponent(latitude) + "&lon=" + encodeURIComponent(longitude) + "&zoom=10&addressdetails=1",
      { headers: { "Accept": "application/json", "User-Agent": "CivicFix/1.0 civic-complaint-routing" } }
    );
    if (!geoResponse.ok) return respond({ error: "We could not verify the city for this location. Please retry later." }, 502);
    const geo = await geoResponse.json();
    const address = geo.address ?? {};
    const names = [address.city, address.town, address.village, address.municipality, address.city_district, address.suburb]
      .filter((value) => typeof value === "string" && value.trim());
    if (!names.length) return respond({ error: "Your location could not be matched to a registered CivicFix city. Please contact support for location mapping." }, 422);

    const { data: cities, error: cityError } = await admin.from("cities").select("id,name,state").eq("is_active", true);
    if (cityError) throw cityError;
    const normalizedNames = names.map((value) => value.trim().toLocaleLowerCase());
    const normalizedState = String(address.state ?? "").trim().toLocaleLowerCase();
    const matches = (cities ?? []).filter((city) =>
      normalizedNames.includes(String(city.name).trim().toLocaleLowerCase()) &&
      (!city.state || !normalizedState || String(city.state).trim().toLocaleLowerCase() === normalizedState)
    );
    if (matches.length !== 1) {
      return respond({ error: matches.length
        ? "The location matches more than one registered city. Please contact support for manual routing."
        : "This location is outside a registered CivicFix city. Your complaint has not been submitted." }, 422);
    }

    const { data: issue, error: insertError } = await admin.from("issues").insert({
      title, description, category, latitude, longitude,
      before_photo_url: body.before_photo_url ?? null,
      additional_photo_url: body.additional_photo_url ?? null,
      reporter_id: user.id, city_id: matches[0].id, status: "open",
    }).select("*").single();
    if (insertError) throw insertError;
    return respond({ ok: true, issue, city: matches[0].name });
  } catch (error) {
    return respond({ error: error instanceof Error ? error.message : String(error) }, 400);
  }
});
