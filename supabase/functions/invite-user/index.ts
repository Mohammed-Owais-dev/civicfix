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

    const { action, email, fullName, role, departmentId, cityName, cityState } = await req.json();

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

    if (action === "assign_citizen") {
      if (actorRole !== "city_admin" || !callerProfile.city_id) {
        return jsonResponse({ error: "Only an assigned City Admin can assign residents to a city." }, 403);
      }
      const residentEmail = String(email || "").trim().toLowerCase();
      if (!residentEmail) return jsonResponse({ error: "Enter the resident's account email." }, 400);
      const { data: resident, error: residentLookupError } = await adminClient
        .from("profiles")
        .select("id,role,city_id")
        .ilike("email", residentEmail)
        .maybeSingle();
      if (residentLookupError) throw residentLookupError;
      if (!resident) return jsonResponse({ error: "No CivicFix account was found for this email." }, 404);
      if (resident.role !== "citizen") return jsonResponse({ error: "This account is not a citizen account." }, 400);
      if (resident.city_id && resident.city_id !== callerProfile.city_id) {
        return jsonResponse({ error: "This resident is already assigned to another city." }, 403);
      }
      const { error: residentUpdateError } = await adminClient
        .from("profiles")
        .update({ city_id: callerProfile.city_id })
        .eq("id", resident.id);
      if (residentUpdateError) throw residentUpdateError;
      return jsonResponse({ ok: true, residentAssigned: true, userId: resident.id, cityId: callerProfile.city_id });
    }

    // Only the Super Admin can provision City Admins and Department Heads.
    // Department Heads can invite staff only into their own department.
    // City Admins have no invitation or role-management permission.
    const allowed = actorRole === "admin"
      ? ["city_admin", "department_head", "staff"].includes(role)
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
    } else if (actorRole === "admin") {
      if (["department_head", "staff"].includes(role) && !assignedDepartmentId) {
        return jsonResponse({ error: "Select the department for this team member." }, 400);
      }
      if (assignedDepartmentId) {
        const { data: department } = await adminClient
          .from("departments")
          .select("id,city_id")
          .eq("id", assignedDepartmentId)
          .maybeSingle();
        if (!department) return jsonResponse({ error: "Department not found." }, 404);
        cityId = department.city_id;
      }
    }

    const normalizedEmail = String(email || "").trim().toLowerCase();
    const normalizedFullName = String(fullName || "").trim();

    if (!normalizedEmail) {
      return jsonResponse({ error: "Email address is required." }, 400);
    }

    // If this email already has a CivicFix profile, change that account's
    // role and assignments instead of trying to create a duplicate Auth user.
    const { data: existingProfile, error: existingProfileError } = await adminClient
      .from("profiles")
      .select("id,city_id,department_id,role")
      .ilike("email", normalizedEmail)
      .limit(1)
      .maybeSingle();

    if (existingProfileError) throw existingProfileError;

    if (existingProfile) {
      if (existingProfile.id === caller.id) {
        return jsonResponse({ error: "You cannot change your own role from this screen." }, 403);
      }
      if (actorRole === "city_admin") {
        if (existingProfile.city_id && existingProfile.city_id !== cityId) {
          return jsonResponse({ error: "This user belongs to another city. You cannot reassign their account." }, 403);
        }
        if (["admin", "city_admin"].includes(existingProfile.role)) {
          return jsonResponse({ error: "City Admins cannot change Super Admin or other City Admin accounts." }, 403);
        }
      }
      if (actorRole === "department_head") {
        if (existingProfile.city_id && existingProfile.city_id !== cityId) {
          return jsonResponse({ error: "This user belongs to another city." }, 403);
        }
        if (existingProfile.department_id && existingProfile.department_id !== assignedDepartmentId) {
          return jsonResponse({ error: "You can only manage accounts in your own department." }, 403);
        }
        if (["admin", "city_admin", "department_head"].includes(existingProfile.role)) {
          return jsonResponse({ error: "You cannot change this user's role." }, 403);
        }
      }

      const profileChanges: Record<string, unknown> = {
        role,
        department_id: assignedDepartmentId,
        city_id: cityId,
      };
      if (normalizedFullName) profileChanges.full_name = normalizedFullName;

      const { data: updatedProfile, error: profileUpdateError } = await adminClient
        .from("profiles")
        .update(profileChanges)
        .eq("id", existingProfile.id)
        .select("id")
        .maybeSingle();

      if (profileUpdateError) throw profileUpdateError;
      if (!updatedProfile) {
        return jsonResponse({ error: "The existing account was found, but its role could not be updated." }, 409);
      }

      return jsonResponse({
        ok: true,
        existingUser: true,
        userId: existingProfile.id,
        cityId,
        message: "Existing user's role and assignment updated successfully.",
      });
    }

    const { data, error } = await adminClient.auth.admin.inviteUserByEmail(
      normalizedEmail,
      { data: { full_name: normalizedFullName } }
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

    return jsonResponse({
      ok: true,
      existingUser: false,
      userId: data.user.id,
      cityId,
      message: "Invitation sent successfully.",
    });
  } catch (err) {
    return jsonResponse({
      error: err instanceof Error ? err.message : String(err),
    }, 400);
  }
});
