import { getSupabaseClient } from "../../services/supabase.client.js";
import { uploadIssuePhoto } from "../../services/storage.service.js";

export async function fetchIssues({ status = "all", category = "all", search = "", reporterId = null, assignedStaffId = null, departmentId = null } = {}) {
  const supabase = getSupabaseClient();
  let query = supabase
    .from("issues")
    .select("*, departments(name), profiles!issues_reporter_id_fkey(full_name)")
    .order("created_at", { ascending: false });

  if (status && status !== "all") query = query.eq("status", status);
  if (category && category !== "all") query = query.eq("category", category);
  if (reporterId) query = query.eq("reporter_id", reporterId);
  if (assignedStaffId) query = query.eq("assigned_staff_id", assignedStaffId);
  if (departmentId) query = query.eq("department_id", departmentId);
  if (search && search.trim()) {
    const q = search.trim();
    query = query.or(`title.ilike.%${q}%,description.ilike.%${q}%`);
  }

  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

export async function createIssue({ title, description, category, latitude, longitude, addressText, photoFile, reporterId }) {
  const supabase = getSupabaseClient();
  let beforePhotoUrl = null;

  if (photoFile) {
    beforePhotoUrl = await uploadIssuePhoto(photoFile, "before");
  }

  const { data, error } = await supabase
    .from("issues")
    .insert({
      title: title.trim(),
      description: description.trim(),
      category,
      latitude,
      longitude,
      before_photo_url: beforePhotoUrl,
      reporter_id: reporterId,
      status: "open",
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function toggleUpvote(issueId, userId) {
  const supabase = getSupabaseClient();
  const { data: existing } = await supabase
    .from("issue_upvotes")
    .select("issue_id")
    .eq("issue_id", issueId)
    .eq("user_id", userId)
    .maybeSingle();

  if (existing) {
    await supabase.from("issue_upvotes").delete().eq("issue_id", issueId).eq("user_id", userId);
    return { upvoted: false };
  }

  await supabase.from("issue_upvotes").insert({ issue_id: issueId, user_id: userId });
  return { upvoted: true };
}

export async function fetchComments(issueId) {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("issue_comments")
    .select("*, profiles(full_name, role)")
    .eq("issue_id", issueId)
    .order("created_at", { ascending: true });

  if (error) throw error;
  return data || [];
}

export async function addComment({ issueId, authorId, body, isOfficial = false }) {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("issue_comments")
    .insert({
      issue_id: issueId,
      author_id: authorId,
      body: body.trim(),
      is_official: isOfficial,
    })
    .select("*, profiles(full_name, role)")
    .single();

  if (error) throw error;
  return data;
}

export async function updateIssueStatus({ issueId, status, resolutionNote = null, afterPhotoFile = null, assignedStaffId = undefined, departmentId = undefined }) {
  const supabase = getSupabaseClient();
  const payload = { status, updated_at: new Date().toISOString() };

  if (resolutionNote !== null) payload.resolution_note = resolutionNote;
  if (assignedStaffId !== undefined) payload.assigned_staff_id = assignedStaffId;
  if (departmentId !== undefined) payload.department_id = departmentId;
  if (afterPhotoFile) {
    payload.after_photo_url = await uploadIssuePhoto(afterPhotoFile, "after");
  }

  const { data, error } = await supabase
    .from("issues")
    .update(payload)
    .eq("id", issueId)
    .select()
    .single();

  if (error) throw error;
  return data;
}