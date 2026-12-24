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
    ["profile", "/profile", "My details", "Name, email and language"],
    ["security", "/security", "Password & safety", "Keep your account safe"],
    ["settings", "/settings", "App settings", "Language, colours and alerts"],
  ];
  return `
    <section class="account-page animate-fade-up">
      <header class="account-heading">
        <div><span class="account-eyebrow">YOUR ACCOUNT</span><h1>${title}</h1><p>${description}</p></div>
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
          <div class="account-sidebar-foot"><span class="account-secure-dot"></span> Need help? Ask someone you trust.</div>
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
      <div class="account-card-heading"><div><h2>Your details</h2><p>Make sure your name is correct. This helps us identify your reports.</p></div><span class="account-section-icon">01</span></div>
      <form id="account-profile-form">
        <div class="account-profile-banner">
          <div class="account-avatar account-avatar-large">${initials(user.full_name || user.email)}</div>
          <div><strong>${escapeHtml(user.full_name || "CivicFix User")}</strong><span>Your CivicFix account</span></div>
          <span class="account-verified-label">Account active</span>
        </div>
        <div class="account-form-grid">
          ${field("Your name", "account-full-name", user.full_name, { placeholder: "Type your name" })}
          ${field("Email address", "account-email", user.email, { type: "email", readonly: true, hint: "This email cannot be changed here." })}
          ${field("Account type", "account-role", accountRoles[user.role] || "Member", { readonly: true })}
          <label class="account-field" for="account-language"><span>App language</span><select id="account-language" class="glass-input"><option value="en">English</option><option value="te">తెలుగు (Telugu)</option><option value="hi">हिन्दी (Hindi)</option></select><small>Choose the language you want to read.</small></label>
        </div>
        <div class="account-form-footer"><span class="account-form-note">Press Save when you finish.</span><button class="btn btn-primary" type="submit">Save my details</button></div>
      </form>
    </section>
    <section class="account-card glass-card account-info-card"><div><h3>About your account</h3><p>This account keeps your reports together. You do not need to change anything here.</p></div><code>${escapeHtml(user.id || "Unavailable")}</code></section>`;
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
