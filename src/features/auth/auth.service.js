import { getSupabaseClient } from "../../services/supabase.client.js";
import { isInternalRole } from "../../utils/permissions.js";
import { ROLES } from "../../config/constants.js";

// Password login (useful for internal Staff, Dept Heads, and Admins)
export async function signInWithPassword(email, password) {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw error;
  return await fetchCurrentProfile(data.user.id);
}

// Continue with Google (Citizens)
export async function signInWithGoogle() {
  const supabase = getSupabaseClient();
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: window.location.origin + "/login",
    },
  });
  if (error) throw error;
}

// Step 1: Send 6-digit OTP to email (auto-creates citizen account if new)
export async function sendEmailOtp({ email, fullName = "", preferredLang = "en", shouldCreateUser = true }) {
  const supabase = getSupabaseClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: email.trim(),
    options: {
      shouldCreateUser,
      data: {
        full_name: fullName.trim() || "Citizen",
        preferred_lang: preferredLang,
      },
    },
  });
  if (error) throw error;
}

// Step 2: Verify the 6-digit OTP
export async function verifyEmailOtp(email, token) {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.auth.verifyOtp({
    email: email.trim(),
    token: token.trim(),
    type: "email",
  });
  if (error) throw error;
  const uid = data?.user?.id || data?.session?.user?.id;
  return await fetchCurrentProfile(uid);
}

/** Send Supabase password-recovery email and return the user to the login page. */
export async function requestPasswordReset(email) {
  const supabase = getSupabaseClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: `${window.location.origin}/login`,
  });
  if (error) throw error;
}

/** Listen for the recovery session created when the user opens the email link. */
export function listenForPasswordRecovery(callback) {
  const supabase = getSupabaseClient();
  const { data } = supabase.auth.onAuthStateChange((event) => {
    if (event === "PASSWORD_RECOVERY") callback();
  });
  return data?.subscription;
}

export async function signOutUser() {
  const supabase = getSupabaseClient();
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function fetchCurrentProfile(userId = null) {
  const supabase = getSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  const uid = userId || user?.id;

  if (!uid) return null;

  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", uid)
    .single();

  if (error || !data) {
    return {
      id: uid,
      email: user?.email || "",
      full_name: user?.user_metadata?.full_name || "",
      role: ROLES.CITIZEN,
    };
  }
  return data;
}

export function getHomeRouteForRole(role) {
  return isInternalRole(role) ? "/dashboard" : "/";
}
/** Set the new account password after the email OTP has been verified. */
export async function setAccountPassword(password) {
  const supabase = getSupabaseClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
}
