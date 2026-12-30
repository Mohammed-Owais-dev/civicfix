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

    const { data: profile, error: profileError } = await admin.from("profiles").select("role,city_id").eq("id", user.id).single();
    if (profileError || !profile || !["admin", "city_admin"].includes(profile.role)) {
      return jsonResponse({ error: "Only administrators and City Admins can send messages." }, 403);
    }

    const body = await req.json();
    const isCityAdmin = profile.role === "city_admin";
    const cityId = isCityAdmin ? profile.city_id : null;
    if (isCityAdmin && !cityId) return jsonResponse({ error: "Your account is not assigned to a city." }, 403);
    if (isCityAdmin && body.cityId && body.cityId !== cityId) return jsonResponse({ error: "You can only message users in your assigned city." }, 403);
    const action = String(body.action ?? "send");
    if (action === "list_recipients") {
      let recipientQuery = admin.from("profiles").select("id,full_name,email,role").or(isCityAdmin ? `role.eq.admin,and(role.eq.city_admin,city_id.neq.${cityId}),and(role.eq.citizen,city_id.eq.${cityId})` : "role.eq.admin,role.eq.city_admin,role.eq.citizen");
      if (isCityAdmin) recipientQuery = recipientQuery.neq("id", user.id);
      const { data, error } = await recipientQuery.order("full_name").limit(2000);
      if (error) return jsonResponse({ error: "Could not load eligible recipients: " + error.message }, 500);
      return jsonResponse({ recipients: data || [] });
    }
    if (action === "edit") {
      const messageId = String(body.messageId ?? "");
      const title = String(body.title ?? "").trim();
      const message = String(body.message ?? "").trim();
      if (!messageId || !title || title.length > 100 || !message || message.length > 1500) return jsonResponse({ error: "A valid message, subject and message ID are required." }, 400);
      let campaignQuery = admin.from("admin_messages").select("id").eq("id", messageId).eq("sender_id", user.id);
      if (isCityAdmin) campaignQuery = campaignQuery.eq("city_id", cityId);
      const { data: campaign, error: campaignError } = await campaignQuery.single();
      if (campaignError || !campaign) return jsonResponse({ error: "Message not found or not editable." }, 404);
      const { error: updateCampaignError } = await admin.from("admin_messages").update({ title, message, updated_at: new Date().toISOString() }).eq("id", messageId);
      if (updateCampaignError) return jsonResponse({ error: "Could not update message: " + updateCampaignError.message }, 500);
      const { data: recipients } = await admin.from("admin_message_recipients").select("notification_id").eq("message_id", messageId);
      const ids = (recipients || []).map((row) => row.notification_id).filter(Boolean);
      if (ids.length) {
        const { error: notificationError } = await admin.from("notifications").update({ title, message }).in("id", ids);
        if (notificationError) return jsonResponse({ error: "Message updated, but notification copies could not be updated: " + notificationError.message }, 500);
      }
      return jsonResponse({ ok: true, updatedCount: ids.length });
    }
    const audience = String(body.audience ?? "");
    const title = String(body.title ?? "").trim();
    const message = String(body.message ?? "").trim();
    const targetUserIds = Array.isArray(body.targetUserIds) ? [...new Set(body.targetUserIds.map((id: unknown) => String(id).trim()).filter(Boolean))] : [];
    const allowed = isCityAdmin ? ["admins", "city_admins", "citizens", "user"] : ["citizens", "all_users", "department_heads", "staff", "admins", "user"];
    if (!allowed.includes(audience)) return jsonResponse({ error: "Choose a valid recipient group." }, 400);
    if (!title || title.length > 100 || !message || message.length > 1500) {
      return jsonResponse({ error: "Subject is required (max 100 characters) and message is required (max 1500 characters)." }, 400);
    }

    let query = admin.from("profiles").select("id,role,city_id");
    if (audience === "citizens") query = query.eq("role", "citizen");
    if (audience === "admins") query = query.eq("role", "admin");
    if (audience === "city_admins") query = query.eq("role", "city_admin").neq("id", user.id);
    if (audience === "user") {
      if (!targetUserIds.length) return jsonResponse({ error: "Select at least one recipient." }, 400);
      if (targetUserIds.length > 500) return jsonResponse({ error: "Select no more than 500 recipients at once." }, 400);
      query = query.in("id", targetUserIds);
    }
    if (isCityAdmin) {
      if (audience === "citizens") query = query.eq("city_id", cityId);
      if (audience === "city_admins") query = query.neq("city_id", cityId);
    }
    const { data: recipients, error: recipientError } = await query.limit(5000);
    if (recipientError) return jsonResponse({ error: "Could not load recipients: " + recipientError.message }, 500);
    if (isCityAdmin && audience === "user") {
      const invalid = (recipients || []).some((recipient) => recipient.id === user.id || !(recipient.role === "admin" || (recipient.role === "city_admin" && recipient.city_id !== cityId) || (recipient.role === "citizen" && recipient.city_id === cityId)));
      if (invalid || (recipients || []).length !== targetUserIds.length) return jsonResponse({ error: "You can message only Super Admins, other City Admins, and citizens in your city." }, 403);
    }
    if (!recipients?.length) return jsonResponse({ error: "No matching recipients were found." }, 404);

    const { data: campaign, error: campaignError } = await admin.from("admin_messages").insert({ sender_id: user.id, title, message, audience, city_id: cityId }).select("id").single();
    if (campaignError || !campaign) return jsonResponse({ error: "Could not create message record: " + (campaignError?.message || "Unknown error") }, 500);
    const rows = recipients.map((recipient) => ({ user_id: recipient.id, type: "admin_message", title, message }));
    const { data: notifications, error: insertError } = await admin.from("notifications").insert(rows).select("id,user_id");
    if (insertError || !notifications) {
      await admin.from("admin_messages").delete().eq("id", campaign.id);
      return jsonResponse({ error: "Message delivery failed: " + (insertError?.message || "Unknown error") }, 500);
    }
    const trackingRows = notifications.map((notification) => ({ message_id: campaign.id, user_id: notification.user_id, notification_id: notification.id }));
    const { error: trackingError } = await admin.from("admin_message_recipients").insert(trackingRows);
    if (trackingError) return jsonResponse({ error: "Message sent, but read tracking could not be recorded: " + trackingError.message }, 500);
    return jsonResponse({ ok: true, messageId: campaign.id, sentCount: rows.length });
  } catch (error) {
    return jsonResponse({ error: error instanceof Error ? error.message : String(error) }, 400);
  }
});
