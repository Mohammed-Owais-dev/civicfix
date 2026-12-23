import { getSupabaseClient } from "./supabase.client.js";
import { ENV } from "../config/env.js";

export async function uploadIssuePhoto(file, folder = "before") {
  if (!file) return null;
  const supabase = getSupabaseClient();
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
  const filePath = `${folder}/${Date.now()}-${crypto.randomUUID()}.${ext}`;

  const { error } = await supabase.storage
    .from(ENV.STORAGE_BUCKET)
    .upload(filePath, file, {
      cacheControl: "3600",
      upsert: false,
    });

  if (error) throw error;

  const { data } = supabase.storage
    .from(ENV.STORAGE_BUCKET)
    .getPublicUrl(filePath);

  return data.publicUrl;
}