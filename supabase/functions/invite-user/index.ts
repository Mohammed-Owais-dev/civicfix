import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

serve(async (req) => {
  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const { email, fullName, role, departmentId } = await req.json();

    const adminClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Verify caller is an authenticated admin or department_head
    const callerToken = authHeader.replace("Bearer ", "");
    const { data: { user: caller } } = await adminClient.auth.getUser(callerToken);
    if (!caller) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });

    const { data: callerProfile } = await adminClient
      .from("profiles")
      .select("role")
      .eq("id", caller.id)
      .single();

    if (!callerProfile || !["admin", "department_head"].includes(callerProfile.role)) {
      return new Response(JSON.stringify({ error: "Forbidden" }), { status: 403 });
    }

    if (callerProfile.role === "department_head" && role !== "staff") {
      return new Response(JSON.stringify({ error: "Department heads can only invite staff" }), { status: 403 });
    }

    // Send invite link via Supabase Auth Admin API
    const { data, error } = await adminClient.auth.admin.inviteUserByEmail(email, {
      data: { full_name: fullName },
    });
    if (error) throw error;

    // Assign the internal role on the created profile
    await adminClient
      .from("profiles")
      .update({ role, department_id: departmentId || null, must_change_password: true })
      .eq("id", data.user.id);

    return new Response(JSON.stringify({ ok: true, userId: data.user.id }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), { status: 400 });
  }
});