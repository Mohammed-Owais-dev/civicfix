import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-retry-count",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const jsonResponse = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  try {
    if (req.method !== "POST") {
      return jsonResponse({ error: "Method not allowed" }, 405);
    }

    const authHeader = req.headers.get("Authorization") ?? "";
    const callerToken = authHeader.replace(/^Bearer\s+/i, "");
    if (!callerToken) return jsonResponse({ error: "Unauthorized" }, 401);

    const { email, fullName, role, departmentId, cityName, cityState } = await req.json();

    const adminClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const { data: { user: caller }, error: authError } = await adminClient.auth.getUser(callerToken);
    if (authError || !caller) return jsonResponse({ error: "Unauthorized" }, 401);

    const { data: callerProfile, error: callerProfileError } = await adminClient
      .from("profiles").select("role,city_id,department_id").eq("id", caller.id).single();
    if (callerProfileError || !callerProfile) {
      return jsonResponse({ error: "Profile not found" }, 403);
    }

    const actorRole = callerProfile.role;
    const allowed = actorRole === "admin"
      ? ["city_admin", "department_head", "staff"].includes(role)
      : actorRole === "city_admin"
        ? ["department_head", "staff"].includes(role)
        : actorRole === "department_head" && role === "staff";

    if (!allowed) {
      return jsonResponse({ error: "You do not have permission to invite this role." }, 403);
    }

    let cityId = actorRole === "city_admin" || actorRole === "department_head"
      ? callerProfile.city_id
      : null;
    let assignedDepartmentId = departmentId || null;

    if (role === "city_admin") {
      if (!String(cityName || "").trim() || !String(cityState || "").trim()) {
        return jsonResponse({
          error: "City name and state are required for a City Admin invitation.",
        }, 400);
      }

      const { data: city, error: cityError } = await adminClient
        .from("cities")
        .upsert(
          { name: String(cityName).trim(), state: String(cityState).trim() },
          { onConflict: "name,state" }
        )
        .select("id")
        .single();

      if (cityError || !city) throw cityError || new Error("Could not create city.");
      cityId = city.id;
      assignedDepartmentId = null;
    } else if (actorRole === "city_admin") {
      if (!cityId) {
        return jsonResponse({ error: "Your account is not assigned to a city." }, 403);
      }

      if (role === "department_head" && !assignedDepartmentId) {
        return jsonResponse({ error: "Select a department for the Department Head." }, 400);
      }

      if (assignedDepartmentId) {
        const { data: department } = await adminClient
          .from("departments")
          .select("id")
          .eq("id", assignedDepartmentId)
          .eq("city_id", cityId)
          .maybeSingle();

        if (!department) {
          return jsonResponse({
            error: "The selected department does not belong to your city.",
          }, 403);
        }
      }
    } else if (actorRole === "department_head") {
      cityId = callerProfile.city_id;
      assignedDepartmentId = callerProfile.department_id;

      if (!assignedDepartmentId) {
        return jsonResponse({
          error: "Your account is not assigned to a department.",
        }, 403);
      }
    } else if (assignedDepartmentId) {
      const { data: department } = await adminClient
        .from("departments")
        .select("id,city_id")
        .eq("id", assignedDepartmentId)
        .maybeSingle();

      if (!department) return jsonResponse({ error: "Department not found." }, 404);
      cityId = department.city_id;
    }

    const { data, error } = await adminClient.auth.admin.inviteUserByEmail(
      String(email || "").trim(),
      { data: { full_name: String(fullName || "").trim() } }
    );

    if (error) throw error;

    const { error: profileUpdateError } = await adminClient
      .from("profiles")
      .update({
        role,
        department_id: assignedDepartmentId,
        city_id: cityId,
        must_change_password: true,
      })
      .eq("id", data.user.id);

    if (profileUpdateError) {
      await adminClient.auth.admin.deleteUser(data.user.id);
      throw profileUpdateError;
    }

    return jsonResponse({ ok: true, userId: data.user.id, cityId });
  } catch (err) {
    return jsonResponse({
      error: err instanceof Error ? err.message : String(err),
    }, 400);
  }
});
