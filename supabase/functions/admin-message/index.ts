import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  try {
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!token) return jsonResponse({ error: "Unauthorized" }, 401);
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) return jsonResponse({ error: "Server configuration is incomplete." }, 500);

    const admin = createClient(url, serviceKey);
    const { data: { user }, error: authError } = await admin.auth.getUser(token);
    if (authError || !user) return jsonResponse({ error: "Unauthorized" }, 401);

    const { data: profile, error: profileError } = await admin.from("profiles").select("role").eq("id", user.id).single();
    if (profileError || profile?.role !== "admin") return jsonResponse({ error: "Only administrators can send platform messages." }, 403);

    const body = await req.json();
    const audience = String(body.audience ?? "");
    const title = String(body.title ?? "").trim();
    const message = String(body.message ?? "").trim();
    const targetUserIds = Array.isArray(body.targetUserIds) ? [...new Set(body.targetUserIds.map((id: unknown) => String(id).trim()).filter(Boolean))] : [];
    const allowed = ["citizens", "all_users", "department_heads", "staff", "admins", "user"];
    if (!allowed.includes(audience)) return jsonResponse({ error: "Choose a valid recipient group." }, 400);
    if (!title || title.length > 100 || !message || message.length > 1500) {
      return jsonResponse({ error: "Subject is required (max 100 characters) and message is required (max 1500 characters)." }, 400);
    }

    let query = admin.from("profiles").select("id");
    if (audience === "citizens") query = query.eq("role", "citizen");
    if (audience === "department_heads") query = query.eq("role", "department_head");
    if (audience === "staff") query = query.eq("role", "staff");
    if (audience === "admins") query = query.eq("role", "admin");
    if (audience === "user") {
      if (!targetUserIds.length) return jsonResponse({ error: "Select at least one user." }, 400);
      if (targetUserIds.length > 500) return jsonResponse({ error: "Select no more than 500 users at once." }, 400);
      query = query.in("id", targetUserIds);
    }
    const { data: recipients, error: recipientError } = await query.limit(5000);
    if (recipientError) return jsonResponse({ error: "Could not load recipients: " + recipientError.message }, 500);
    if (!recipients?.length) return jsonResponse({ error: "No matching recipients were found." }, 404);

    const rows = recipients.map((recipient) => ({
      user_id: recipient.id,
      type: "admin_message",
      title,
      message,
    }));
    const { error: insertError } = await admin.from("notifications").insert(rows);
    if (insertError) return jsonResponse({ error: "Message delivery failed: " + insertError.message }, 500);
    return jsonResponse({ ok: true, sentCount: rows.length });
  } catch (error) {
    return jsonResponse({ error: error instanceof Error ? error.message : String(error) }, 400);
  }
});
