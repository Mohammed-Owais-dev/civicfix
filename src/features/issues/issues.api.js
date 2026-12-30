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

  const issues = data || [];
  if (!issues.length) return issues;

  // Read the real supporter rows and calculate the count for each issue.
  const issueIds = issues.map((issue) => issue.id);
  const { data: supportRows, error: supportError } = await supabase
    .from("issue_upvotes")
    .select("issue_id")
    .in("issue_id", issueIds);

  if (supportError) throw supportError;

  const supportCounts = new Map();
  for (const row of supportRows || []) {
    supportCounts.set(row.issue_id, (supportCounts.get(row.issue_id) || 0) + 1);
  }

  return issues.map((issue) => ({
    ...issue,
    upvotes_count: supportCounts.get(issue.id) || 0,
  }));
}

export async function createIssue({ title, description, category, latitude, longitude, addressText, photoFiles = [], reporterId }) {
  const supabase = getSupabaseClient();
  if (!Array.isArray(photoFiles) || photoFiles.length < 1 || photoFiles.length > 2) {
    throw new Error("A report must include 1 or 2 live camera photos.");
  }
  const uploadedPhotos = await Promise.all(photoFiles.map((file, index) => uploadIssuePhoto(file, index === 0 ? "before" : "before/extra")));
  const beforePhotoUrl = uploadedPhotos[0];
  const additionalPhotoUrl = uploadedPhotos[1] || null;

  const { data, error } = await supabase.functions.invoke("create-issue", {
    body: {
      title: title.trim(),
      description: description.trim(),
      category,
      latitude,
      longitude,
      before_photo_url: beforePhotoUrl,
      additional_photo_url: additionalPhotoUrl,
    },
  });

  if (error) {
    let message = error.message || "Could not submit the complaint.";
    try {
      const payload = await error.context?.clone?.().json?.();
      if (payload?.error) message = payload.error;
    } catch {}
    throw new Error(message);
  }
  if (!data?.issue) throw new Error(data?.error || "The complaint could not be routed to a city.");
  return data.issue;
}

export async function toggleUpvote(issueId, userId) {
  const supabase = getSupabaseClient();
  const { data: existing, error: lookupError } = await supabase
    .from("issue_upvotes")
    .select("issue_id")
    .eq("issue_id", issueId)
    .eq("user_id", userId)
    .maybeSingle();

  if (lookupError) throw lookupError;

  let upvoted;
  if (existing) {
    const { error } = await supabase
      .from("issue_upvotes")
      .delete()
      .eq("issue_id", issueId)
      .eq("user_id", userId);
    if (error) throw error;
    upvoted = false;
  } else {
    const { error } = await supabase
      .from("issue_upvotes")
      .insert({ issue_id: issueId, user_id: userId });
    if (error) throw error;
    upvoted = true;
  }

  const { count, error: countError } = await supabase
    .from("issue_upvotes")
    .select("issue_id", { count: "exact", head: true })
    .eq("issue_id", issueId);

  if (countError) throw countError;
  return { upvoted, count: count || 0 };
}

export async function fetchComments(issueId) {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("issue_comments")
    .select("*, profiles(full_name, role, avatar_url)")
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