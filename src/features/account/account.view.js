import { getState, setState } from "../../app/store.js";
import { getSupabaseClient } from "../../services/supabase.client.js";
import { showToast } from "../../components/toast/toast.js";
import { loadLocale } from "../../services/i18n.service.js";

const accountRoles = {
  citizen: "Citizen",
  staff: "Staff",
  department_head: "Department Head",
  admin: "Administrator",
};

const initials = (name = "CivicFix User") =>
  name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();

function accountShell(active, title, description, body) {
  const { user } = getState();
  const links = [
    ["profile", "/profile", "My details"],
    ["security", "/security", "Password"],
    ["settings", "/settings", "Settings"],
  ];
  return `
    <section class="account-page animate-fade-up">
      <header class="account-heading">
        <div><span class="account-eyebrow">ACCOUNT</span><h1>${title}</h1><p>${description}</p></div>
        <span class="account-role-chip">${accountRoles[user?.role] || "Member"}</span>
      </header>
      <div class="account-layout">
        <nav class="account-simple-nav" aria-label="Account pages">
          ${links.map(([key, href, label]) => `
            <a href="${href}" data-link class="account-simple-link ${active === key ? "active" : ""}" ${active === key ? 'aria-current="page"' : ""}>${label}<span aria-hidden="true">›</span></a>`).join("")}
        </nav>
        <div class="account-main">${body}</div>
      </div>
    </section>`;
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
}

function field(label, id, value, options = {}) {
  const { type = "text", placeholder = "", readonly = false, hint = "" } = options;
  return `
    <label class="account-field" for="${id}">
      <span>${label}</span>
      <input id="${id}" class="glass-input" type="${type}" value="${escapeHtml(value || "")}" placeholder="${placeholder}" ${readonly ? "readonly" : ""} autocomplete="off">
      ${hint ? `<small>${hint}</small>` : ""}
    </label>`;
}

async function compressAvatarImage(file) {
  const sourceUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = sourceUrl;
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error("This image could not be opened."));
    });
    const size = Math.min(image.naturalWidth, image.naturalHeight);
    const sx = Math.floor((image.naturalWidth - size) / 2);
    const sy = Math.floor((image.naturalHeight - size) / 2);
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image optimization is not supported in this browser.");
    context.drawImage(image, sx, sy, size, size, 0, 0, 256, 256);
    for (const quality of [0.82, 0.72, 0.62, 0.52]) {
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", quality));
      if (blob && blob.type === "image/webp" && blob.size <= 300 * 1024) return blob;
    }
    throw new Error("Could not compress this photo enough. Try another image.");
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }
}

export function renderProfilePage(root) {
  const { user } = getState();
  if (!root || !user) return;
  const body = `
    <section class="account-card glass-card">
      <div class="account-card-heading"><div><h2>Your details</h2><p>Make sure your name is correct. This helps us identify your reports.</p></div><span class="account-section-icon">01</span></div>
      <div class="profile-photo-editor">
        <div class="profile-photo-preview" id="profile-photo-preview" aria-label="Profile photo preview">
          ${user.avatar_url ? `<img src="${escapeHtml(user.avatar_url)}" alt="Your profile photo">` : `<span>${initials(user.full_name || user.email || "CivicFix User")}</span>`}
        </div>
        <div class="profile-photo-controls">
          <strong>Profile picture</strong>
          <p>Choose a clear photo. CivicFix automatically crops it square and compresses it before upload.</p>
          <input id="profile-photo-input" type="file" accept="image/jpeg,image/png,image/webp" hidden>
          <div class="profile-photo-actions">
            <button class="btn btn-glass" id="choose-profile-photo" type="button">Choose photo</button>
            <button class="btn btn-primary" id="save-profile-photo" type="button" disabled>Save photo</button>
            ${user.avatar_url ? `<button class="btn btn-glass profile-photo-remove" id="remove-profile-photo" type="button">Remove</button>` : ""}
          </div>
          <small>JPG, PNG or WebP · Up to 8 MB · Optimized to 256 × 256 px</small>
        </div>
      </div>
      <form id="account-profile-form">
        
        <div class="account-form-grid">
          ${field("Your name", "account-full-name", user.full_name, { placeholder: "Type your name" })}
          ${field("Email address", "account-email", user.email, { type: "email", readonly: true, hint: "This email cannot be changed here." })}
          ${field("Account type", "account-role", accountRoles[user.role] || "Member", { readonly: true })}
        </div>
        <div class="account-form-footer"><span class="account-form-note">Save your changes when finished.</span><button class="btn btn-primary" type="submit">Save my details</button></div>
      </form>
    </section>
    <section class="account-card glass-card account-info-card"><div><h3>Need help?</h3><p>If any information is incorrect or you need help using CivicFix, ask someone you trust or contact the CivicFix support team.</p></div></section>`;
  root.innerHTML = accountShell("profile", "Your profile", "Update your name and check your account details.", body);
  const photoInput = root.querySelector("#profile-photo-input");
  const photoPreview = root.querySelector("#profile-photo-preview");
  const savePhotoButton = root.querySelector("#save-profile-photo");
  let optimizedAvatar = null;
  let previewObjectUrl = null;

  root.querySelector("#choose-profile-photo").addEventListener("click", () => photoInput.click());
  photoInput.addEventListener("change", async () => {
    const file = photoInput.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      showToast("Choose a JPG, PNG or WebP image.", "error");
      photoInput.value = "";
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      showToast("Choose an image smaller than 8 MB.", "error");
      photoInput.value = "";
      return;
    }
    try {
      savePhotoButton.disabled = true;
      savePhotoButton.textContent = "Optimizing…";
      optimizedAvatar = await compressAvatarImage(file);
      if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
      previewObjectUrl = URL.createObjectURL(optimizedAvatar);
      photoPreview.innerHTML = `<img src="${previewObjectUrl}" alt="New profile photo preview">`;
      savePhotoButton.disabled = false;
      savePhotoButton.textContent = "Save photo";
      showToast(`Photo optimized to ${Math.max(1, Math.round(optimizedAvatar.size / 1024))} KB.`, "success");
    } catch (error) {
      optimizedAvatar = null;
      savePhotoButton.disabled = true;
      savePhotoButton.textContent = "Save photo";
      showToast(error?.message || "Could not process this image.", "error");
    }
  });

  savePhotoButton.addEventListener("click", async () => {
    if (!optimizedAvatar) return;
    savePhotoButton.disabled = true;
    savePhotoButton.textContent = "Uploading…";
    try {
      const supabase = getSupabaseClient();
      const filePath = `${user.id}/avatar.webp`;
      const { error: uploadError } = await supabase.storage.from("avatars").upload(filePath, optimizedAvatar, {
        contentType: "image/webp", cacheControl: "3600", upsert: true,
      });
      if (uploadError) throw uploadError;
      const { data } = supabase.storage.from("avatars").getPublicUrl(filePath);
      const avatarUrl = `${data.publicUrl}?v=${Date.now()}`;
      const { error: profileError } = await supabase.from("profiles")
        .update({ avatar_url: avatarUrl }).eq("id", user.id);
      if (profileError) throw profileError;
      setState({ user: { ...user, avatar_url: avatarUrl } });
      optimizedAvatar = null;
      if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
      document.dispatchEvent(new CustomEvent("civicfix:refresh-chrome"));
      showToast("Profile picture updated.", "success");
      renderProfilePage(root);
    } catch (error) {
      showToast(error?.message || "Could not save your profile picture.", "error");
      savePhotoButton.disabled = false;
      savePhotoButton.textContent = "Save photo";
    }
  });

  root.querySelector("#remove-profile-photo")?.addEventListener("click", async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      const { error } = await getSupabaseClient().from("profiles")
        .update({ avatar_url: null }).eq("id", user.id);
      if (error) throw error;
      setState({ user: { ...user, avatar_url: null } });
      document.dispatchEvent(new CustomEvent("civicfix:refresh-chrome"));
      showToast("Profile picture removed.", "success");
      renderProfilePage(root);
    } catch (error) {
      button.disabled = false;
      showToast(error?.message || "Could not remove the profile picture.", "error");
    }
  });

  root.querySelector("#account-profile-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = event.currentTarget.querySelector('button[type="submit"]');
    const fullName = root.querySelector("#account-full-name").value.trim();
    if (fullName.length < 2) {
      showToast("Please enter a valid name.", "error");
      return;
    }
    button.disabled = true;
    button.textContent = "Saving…";
    try {
      const supabase = getSupabaseClient();
      const { error: authError } = await supabase.auth.updateUser({
        data: { full_name: fullName },
      });
      if (authError) throw authError;
      const { error: profileError } = await supabase.from("profiles")
        .update({ full_name: fullName })
        .eq("id", user.id);
      if (profileError) throw profileError;
      const updatedUser = { ...user, full_name: fullName };
      setState({ user: updatedUser });
      document.dispatchEvent(new CustomEvent("civicfix:refresh-chrome"));
      showToast("Profile updated successfully.", "success");
      renderProfilePage(root);
    } catch (error) {
      showToast(error?.message || "Unable to save profile changes.", "error");
    } finally {
      if (button.isConnected) {
        button.disabled = false;
        button.textContent = "Save changes";
      }
    }
  });
}

export function renderSecurityPage(root) {
  const { user } = getState();
  if (!root || !user) return;
  const body = `
    <section class="account-card glass-card">
      <div class="account-card-heading"><div><h2>Your sign-in</h2><p>These options help keep your account safe.</p></div><span class="account-section-icon">01</span></div>
      <div class="security-method-row"><span class="security-method-icon">✉</span><div><strong>Your email</strong><small>${escapeHtml(user.email || "No email available")}</small></div><span class="security-status">Active</span></div>
      <div class="account-divider"></div>
      <form id="account-password-form" class="account-password-form">
        <h3>Change your password</h3><p>Only do this if you sign in using a password. Use at least 8 characters.</p>
        ${field("New password", "new-password", "", { type: "password", placeholder: "Enter a new password" })}
        ${field("Type the new password again", "confirm-password", "", { type: "password", placeholder: "Enter it one more time" })}
        <div class="account-form-footer"><span class="account-form-note">Do not share your password with anyone.</span><button class="btn btn-primary" type="submit">Save new password</button></div>
      </form>
    </section>
    <section class="account-card glass-card">
      <div class="account-card-heading"><div><h2>This device</h2><p>You are signed in on this device.</p></div><span class="account-status-pill"><i></i> Signed in</span></div>
      <div class="security-method-row"><span class="security-method-icon">⌘</span><div><strong>Current device</strong><small>Current browser session · ${escapeHtml(navigator.userAgent.includes("Windows") ? "Windows" : "Web browser")}</small></div><span class="security-status">Active</span></div>
      <div class="account-form-footer"><span class="account-form-note">Use this only if you want to sign out on every device.</span><button id="signout-all" class="btn btn-glass" type="button">Sign out everywhere</button></div>
    </section>
    <section class="account-card account-warning-card"><div><h3>Keep your account safe</h3><p>Never tell anyone your password or the 6-digit code sent to your email. CivicFix staff will never ask for these codes.</p></div></section>`;
  root.innerHTML = accountShell("security", "Security & privacy", "Change your password or sign out.", body);

  root.querySelector("#account-password-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const password = root.querySelector("#new-password").value;
    const confirm = root.querySelector("#confirm-password").value;
    if (password.length < 8) return showToast("Use at least 8 characters for your password.", "error");
    if (password !== confirm) return showToast("The passwords do not match.", "error");
    const button = event.currentTarget.querySelector('button[type="submit"]');
    button.disabled = true;
    button.textContent = "Updating…";
    try {
      const { error } = await getSupabaseClient().auth.updateUser({ password });
      if (error) throw error;
      event.currentTarget.reset();
      showToast("Password updated successfully.", "success");
    } catch (error) {
      showToast(error?.message || "Password could not be updated.", "error");
    } finally {
      button.disabled = false;
      button.textContent = "Update password";
    }
  });

  root.querySelector("#signout-all").addEventListener("click", async (event) => {
    const button = event.currentTarget;
    if (!window.confirm("Sign out of CivicFix on all devices? You will need to sign in again.")) return;
    button.disabled = true;
    try {
      const { error } = await getSupabaseClient().auth.signOut({ scope: "global" });
      if (error) throw error;
      setState({ user: null });
      document.dispatchEvent(new CustomEvent("civicfix:refresh-chrome"));
      window.history.replaceState({}, "", "/login");
      window.dispatchEvent(new PopStateEvent("popstate"));
      showToast("Signed out from all devices.", "success");
    } catch (error) {
      showToast(error?.message || "Unable to sign out all devices.", "error");
      button.disabled = false;
    }
  });
}

export function renderSettingsPage(root) {
  const { user, theme, lang } = getState();
  if (!root || !user) return;
  const body = `
    <section class="account-card glass-card">
      <div class="account-card-heading"><div><h2>How CivicFix looks</h2><p>Choose the screen style that is easy for you to see.</p></div><span class="account-section-icon">01</span></div>
      <div class="preference-row"><div><strong>Screen colour</strong><small>Choose light or dark mode.</small></div><div class="preference-control"><button type="button" class="preference-choice ${theme === "light" ? "selected" : ""}" data-theme-choice="light">☼ Light screen</button><button type="button" class="preference-choice ${theme === "dark" ? "selected" : ""}" data-theme-choice="dark">◐ Dark screen</button></div></div>
      <div class="account-divider"></div>
      <div class="preference-row"><div><strong>App language</strong><small>Choose the language you want to read.</small></div><select id="settings-language" class="glass-input preference-language"><option value="en">English</option><option value="te">తెలుగు</option><option value="hi">हिन्दी</option></select></div>
    </section>
    <section class="account-card glass-card">
      <div class="account-card-heading"><div><h2>Messages and alerts</h2><p>Choose which updates you want to receive.</p></div><span class="account-section-icon">02</span></div>
      <div class="preference-row"><div><strong>New feature updates</strong><small>Hear about new things in CivicFix.</small></div><label class="account-switch"><input id="pref-announcements" type="checkbox"><span></span></label></div>
      <div class="account-divider"></div>
      <div class="preference-row"><div><strong>Important report updates</strong><small>Messages about your account and reports.</small></div><label class="account-switch"><input id="pref-service" type="checkbox" checked disabled><span></span></label></div>
      <p class="account-footnote">Your choice for feature updates is saved on this device. Important report messages stay on.</p>
    </section>
    <section class="account-card glass-card">
      <div class="account-card-heading"><div><h2>Your privacy</h2><p>Simple information about who can see your details.</p></div><span class="account-section-icon">03</span></div>
      <div class="preference-row"><div><strong>Your personal details</strong><small>Your email is not shown on public report cards.</small></div><span class="security-status">Private</span></div>
      <div class="account-divider"></div>
      <div class="preference-row"><div><strong>Need help?</strong><small>Ask for help with your account details.</small></div><a class="account-text-link" href="mailto:support@civicfix.in?subject=CivicFix%20account%20data%20request">Contact support ↗</a></div>
    </section>`;
  root.innerHTML = accountShell("settings", "Preferences", "Choose your screen, language and alerts.", body);
  const language = root.querySelector("#settings-language");
  language.value = lang || "en";
  const savedPrefs = JSON.parse(localStorage.getItem("civicfix_preferences") || "{}");
  root.querySelector("#pref-announcements").checked = Boolean(savedPrefs.announcements);

  root.querySelectorAll("[data-theme-choice]").forEach((button) => {
    button.addEventListener("click", () => {
      const nextTheme = button.dataset.themeChoice;
      document.documentElement.setAttribute("data-theme", nextTheme);
      localStorage.setItem("civicfix_theme", nextTheme);
      setState({ theme: nextTheme });
      root.querySelectorAll("[data-theme-choice]").forEach((choice) => choice.classList.toggle("selected", choice === button));
      document.dispatchEvent(new CustomEvent("civicfix:refresh-chrome"));
    });
  });
  language.addEventListener("change", async () => {
    const nextLang = language.value;
    localStorage.setItem("civicfix_lang", nextLang);
    setState({ lang: nextLang });
    await loadLocale(nextLang);
    await getSupabaseClient().from("profiles").update({ preferred_lang: nextLang }).eq("id", user.id);
    document.dispatchEvent(new CustomEvent("civicfix:refresh-chrome"));
    showToast("Language preference updated.", "success");
  });
  root.querySelector("#pref-announcements").addEventListener("change", (event) => {
    const prefs = JSON.parse(localStorage.getItem("civicfix_preferences") || "{}");
    prefs.announcements = event.target.checked;
    localStorage.setItem("civicfix_preferences", JSON.stringify(prefs));
    showToast("Preference saved on this device.", "success");
  });
}
