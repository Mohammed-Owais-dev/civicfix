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
    ["profile", "/profile", "Profile", "Manage your personal information"],
    ["security", "/security", "Security & Privacy", "Protect your account"],
    ["settings", "/settings", "Preferences", "Personalize CivicFix"],
  ];
  return `
    <section class="account-page animate-fade-up">
      <header class="account-heading">
        <div><span class="account-eyebrow">ACCOUNT CENTER</span><h1>${title}</h1><p>${description}</p></div>
        <span class="account-role-chip">${accountRoles[user?.role] || "Member"}</span>
      </header>
      <div class="account-layout">
        <aside class="account-sidebar glass-card">
          <div class="account-side-user">
            <div class="account-avatar">${initials(user?.full_name || user?.email)}</div>
            <div class="account-side-meta"><strong>${escapeHtml(user?.full_name || "CivicFix User")}</strong><span>${escapeHtml(user?.email || "")}</span></div>
          </div>
          <nav class="account-side-nav" aria-label="Account pages">
            ${links.map(([key, href, label, hint]) => `
              <a href="${href}" data-link class="account-side-link ${active === key ? "active" : ""}" ${active === key ? 'aria-current="page"' : ""}>
                <span class="account-side-link-copy"><strong>${label}</strong><small>${hint}</small></span>
                <span aria-hidden="true">›</span>
              </a>`).join("")}
          </nav>
          <div class="account-sidebar-foot"><span class="account-secure-dot"></span> Your account is protected by CivicFix</div>
        </aside>
        <div class="account-main">
          ${body}
        </div>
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

export function renderProfilePage(root) {
  const { user } = getState();
  if (!root || !user) return;
  const body = `
    <section class="account-card glass-card">
      <div class="account-card-heading"><div><h2>Personal information</h2><p>Keep your account details accurate and up to date.</p></div><span class="account-section-icon">01</span></div>
      <form id="account-profile-form">
        <div class="account-profile-banner">
          <div class="account-avatar account-avatar-large">${initials(user.full_name || user.email)}</div>
          <div><strong>${escapeHtml(user.full_name || "CivicFix User")}</strong><span>Profile information</span></div>
          <span class="account-verified-label">● Account</span>
        </div>
        <div class="account-form-grid">
          ${field("Full name", "account-full-name", user.full_name, { placeholder: "Enter your full name" })}
          ${field("Email address", "account-email", user.email, { type: "email", readonly: true, hint: "Email is managed by your sign-in provider." })}
          ${field("Account role", "account-role", accountRoles[user.role] || "Member", { readonly: true })}
          <label class="account-field" for="account-language"><span>Preferred language</span><select id="account-language" class="glass-input"><option value="en">English</option><option value="te">తెలుగు (Telugu)</option><option value="hi">हिन्दी (Hindi)</option></select><small>Used for your CivicFix interface.</small></label>
        </div>
        <div class="account-form-footer"><span class="account-form-note">Changes are saved to your CivicFix account.</span><button class="btn btn-primary" type="submit">Save changes</button></div>
      </form>
    </section>
    <section class="account-card glass-card account-info-card"><div><h3>Account identity</h3><p>Your account ID is used to associate reports and activity with your profile.</p></div><code>${escapeHtml(user.id || "Unavailable")}</code></section>`;
  root.innerHTML = accountShell("profile", "Your profile", "Manage the information associated with your CivicFix account.", body);
  const language = root.querySelector("#account-language");
  language.value = user.preferred_lang || getState().lang || "en";

  root.querySelector("#account-profile-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = event.currentTarget.querySelector('button[type="submit"]');
    const fullName = root.querySelector("#account-full-name").value.trim();
    const preferredLang = language.value;
    if (fullName.length < 2) {
      showToast("Please enter a valid name.", "error");
      return;
    }
    button.disabled = true;
    button.textContent = "Saving…";
    try {
      const supabase = getSupabaseClient();
      const { error: authError } = await supabase.auth.updateUser({
        data: { full_name: fullName, preferred_lang: preferredLang },
      });
      if (authError) throw authError;
      const { error: profileError } = await supabase.from("profiles")
        .update({ full_name: fullName, preferred_lang: preferredLang })
        .eq("id", user.id);
      if (profileError) throw profileError;
      const updatedUser = { ...user, full_name: fullName, preferred_lang: preferredLang };
      setState({ user: updatedUser, lang: preferredLang });
      localStorage.setItem("civicfix_lang", preferredLang);
      await loadLocale(preferredLang);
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
      <div class="account-card-heading"><div><h2>Sign-in security</h2><p>Manage how you access your CivicFix account.</p></div><span class="account-section-icon">01</span></div>
      <div class="security-method-row"><span class="security-method-icon">✉</span><div><strong>Email verification</strong><small>${escapeHtml(user.email || "No email available")}</small></div><span class="security-status">Active</span></div>
      <div class="account-divider"></div>
      <form id="account-password-form" class="account-password-form">
        <h3>Change password</h3><p>Set a new password for password-based sign-in. Your provider may require additional verification.</p>
        ${field("New password", "new-password", "", { type: "password", placeholder: "At least 8 characters" })}
        ${field("Confirm new password", "confirm-password", "", { type: "password", placeholder: "Re-enter your new password" })}
        <div class="account-form-footer"><span class="account-form-note">Choose a unique password you don't use elsewhere.</span><button class="btn btn-primary" type="submit">Update password</button></div>
      </form>
    </section>
    <section class="account-card glass-card">
      <div class="account-card-heading"><div><h2>Active session</h2><p>Review this sign-in session.</p></div><span class="account-status-pill"><i></i> Current session</span></div>
      <div class="security-method-row"><span class="security-method-icon">⌘</span><div><strong>This device</strong><small>Current browser session · ${escapeHtml(navigator.userAgent.includes("Windows") ? "Windows" : "Web browser")}</small></div><span class="security-status">Active</span></div>
      <div class="account-form-footer"><span class="account-form-note">Signing out everywhere will end all active CivicFix sessions.</span><button id="signout-all" class="btn btn-glass" type="button">Sign out all devices</button></div>
    </section>
    <section class="account-card account-warning-card"><div><h3>Account protection</h3><p>Never share your one-time verification code or password. CivicFix support will never ask you to disclose them.</p></div></section>`;
  root.innerHTML = accountShell("security", "Security & privacy", "Control account access and keep your information secure.", body);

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
      <div class="account-card-heading"><div><h2>Appearance</h2><p>Adjust the CivicFix interface to your preference.</p></div><span class="account-section-icon">01</span></div>
      <div class="preference-row"><div><strong>Color theme</strong><small>Choose light or dark appearance.</small></div><div class="preference-control"><button type="button" class="preference-choice ${theme === "light" ? "selected" : ""}" data-theme-choice="light">☼ Light</button><button type="button" class="preference-choice ${theme === "dark" ? "selected" : ""}" data-theme-choice="dark">◐ Dark</button></div></div>
      <div class="account-divider"></div>
      <div class="preference-row"><div><strong>Interface language</strong><small>Choose the language used across CivicFix.</small></div><select id="settings-language" class="glass-input preference-language"><option value="en">English</option><option value="te">తెలుగు</option><option value="hi">हिन्दी</option></select></div>
    </section>
    <section class="account-card glass-card">
      <div class="account-card-heading"><div><h2>Communication preferences</h2><p>Choose how you want to receive product updates.</p></div><span class="account-section-icon">02</span></div>
      <div class="preference-row"><div><strong>Product announcements</strong><small>Updates about new CivicFix features.</small></div><label class="account-switch"><input id="pref-announcements" type="checkbox"><span></span></label></div>
      <div class="account-divider"></div>
      <div class="preference-row"><div><strong>Service notifications</strong><small>Important information about your account and reports.</small></div><label class="account-switch"><input id="pref-service" type="checkbox" checked disabled><span></span></label></div>
      <p class="account-footnote">Communication controls are saved in this browser. Server-side email notification delivery must be configured separately.</p>
    </section>
    <section class="account-card glass-card">
      <div class="account-card-heading"><div><h2>Privacy controls</h2><p>Understand the information associated with your account.</p></div><span class="account-section-icon">03</span></div>
      <div class="preference-row"><div><strong>Profile visibility</strong><small>Your email and account details are not shown on public issue cards.</small></div><span class="security-status">Private</span></div>
      <div class="account-divider"></div>
      <div class="preference-row"><div><strong>Account data</strong><small>Request help with account information or data correction.</small></div><a class="account-text-link" href="mailto:support@civicfix.in?subject=CivicFix%20account%20data%20request">Contact support ↗</a></div>
    </section>`;
  root.innerHTML = accountShell("settings", "Preferences", "Customize your CivicFix experience and communication preferences.", body);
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
