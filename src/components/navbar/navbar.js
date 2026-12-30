import { getSupabaseClient } from "../../services/supabase.client.js";
let cleanupDocListeners = null;
let cleanupNotificationChannel = null;

/**
 * Render the fixed mobile navigation dock.
 * The global router handles links marked with data-link.
 */
function renderMobileDock(user = null) {
  const dock = document.getElementById("mobile-dock-root");
  if (!dock) return;

  const currentPath = window.location.pathname || "/";
  const isStaffOrAdmin = ["staff", "dept_head", "city_admin", "admin"].includes(user?.role);
  const links = [
    { path: "/", label: "Home", icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/></svg>' },
    { path: "/explore-map", label: "Explore", icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15m6-12v15"/></svg>' },
    { path: "/report", label: "Report", icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M12 8v8m-4-4h8"/></svg>' },
    ...(user ? [{ path: "/my-reports", label: "My Reports", icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h6"/></svg>' }] : []),
    { path: "/community-impact", label: "Impact", icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3v18h18"/><path d="m7 14 4-4 4 3 6-7"/></svg>' },
  ];

  dock.innerHTML = links.map(({ path, label, icon }) => {
    const active = currentPath === path;
    return `<a class="dock-btn${active ? " active" : ""}" href="${path}" data-link${active ? ' aria-current="page"' : ""}>${icon}<span>${label}</span></a>`;
  }).join("");
}

export function renderNavbar(
  container,
  { user = null, lang = "en", theme = "light", onLangChange, onThemeToggle, onLogout } = {}
) {
  if (!container || typeof container.querySelector !== "function") return;

  if (cleanupDocListeners) {
    cleanupDocListeners();
    cleanupDocListeners = null; 
  }
  if (cleanupNotificationChannel) { cleanupNotificationChannel(); cleanupNotificationChannel = null; }

  const initial = (user?.full_name || user?.email || "U").trim().charAt(0).toUpperCase();
  const avatarMarkup = user?.avatar_url
    ? `<img class="profile-avatar-image" src="${user.avatar_url}" alt="" referrerpolicy="no-referrer">`
    : initial;
  const dropdownAvatarMarkup = user?.avatar_url
    ? `<img class="profile-dd-avatar-image" src="${user.avatar_url}" alt="" referrerpolicy="no-referrer">`
    : initial;
  const roleLabel = user?.role ? user.role.replace("_", " ") : "Citizen";
  const isStaffOrAdmin = ["staff", "dept_head", "city_admin", "admin"].includes(user?.role);
  const currentPath = window.location.pathname || "/";
  const desktopLinks = [
    { path: "/", label: "Home" },
    { path: "/report", label: "Report" },
    ...(user ? [{ path: "/my-reports", label: "My Reports" }] : []),
    { path: "/explore-map", label: "Explore Map" },
    { path: "/community-impact", label: "Impact" },
    { path: "/help", label: "Help" },
    ...(isStaffOrAdmin ? [{ path: "/dashboard", label: "Workspace" }] : []),
  ];

  container.innerHTML = `
    <header class="glass-nav top-navbar">
      <a href="/" class="nav-brand" data-link>
        <span class="brand-logo" aria-hidden="true"><img src="./public/assets/civicfix-logo.svg" alt="" width="34" height="34" /></span>
        <span class="brand-text">CivicFix</span>
      </a>

      <nav class="nav-links" aria-label="Main navigation">
        ${desktopLinks.map(({ path, label }) => {
          const active = currentPath === path;
          return `<a href="${path}" class="nav-link${active ? " active" : ""}" data-link${active ? ' aria-current="page"' : ""}>${label}</a>`;
        }).join("")}
      </nav>

      <div class="nav-actions">
        <div class="nav-language-control">
          <select id="nav-lang" class="nav-lang-select" aria-label="Choose language" title="Choose language">
            <option value="en" ${lang === "en" ? "selected" : ""}>English</option>
            <option value="te" ${lang === "te" ? "selected" : ""}>తెలుగు</option>
            <option value="hi" ${lang === "hi" ? "selected" : ""}>हिन्दी</option>
          </select>
        </div>
        <a href="/notifications" class="nav-notifications-icon${currentPath === "/notifications" ? " active" : ""}" data-link${currentPath === "/notifications" ? ' aria-current="page"' : ""} aria-label="Notifications" title="Notifications">
          <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg>
        </a>

        <button id="nav-theme" class="icon-btn" type="button" aria-label="Toggle theme">
          ${
            theme === "dark"
              ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                   <circle cx="12" cy="12" r="5"/>
                   <line x1="12" y1="1" x2="12" y2="3"/>
                   <line x1="12" y1="21" x2="12" y2="23"/>
                   <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/>
                   <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/>
                   <line x1="1" y1="12" x2="3" y2="12"/>
                   <line x1="21" y1="12" x2="23" y2="12"/>
                   <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/>
                   <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>
                 </svg>`
              : `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                   <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>
                 </svg>`
          }
        </button>

        ${
          user
            ? `
          <div class="profile-menu-wrap">
            <button
              id="profile-trigger"
              class="profile-avatar-btn"
              type="button"
              aria-haspopup="true"
              aria-expanded="false"
              aria-label="Account menu"
            >
              ${avatarMarkup}
            </button>

            <div id="profile-dropdown" class="profile-dropdown glass-card" role="menu" hidden>
              <div class="profile-dd-header">
                <div class="profile-dd-avatar">${dropdownAvatarMarkup}</div>
                <div class="profile-dd-meta">
                  <div class="profile-dd-name">${user.full_name || "CivicFix User"}</div>
                  <div class="profile-dd-email">${user.email || ""}</div>
                  <span class="profile-dd-badge">${roleLabel}</span>
                </div>
              </div>

              <div class="profile-dd-divider"></div>

              <a href="/profile" class="profile-dd-item" role="menuitem" data-link>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/></svg>
                <span>Profile</span>
              </a>

              <a href="/notifications" class="profile-dd-item" role="menuitem" data-link>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg>
                <span>Notifications</span>
              </a>

              <a href="/help" class="profile-dd-item" role="menuitem" data-link>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><path d="M12 17h.01"/></svg>
                <span>Help & Support</span>
              </a>

              <a href="/my-reports" class="profile-dd-item" role="menuitem" data-link>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h6"/></svg>
                <span>My Reports</span>
              </a>

              ${
                isStaffOrAdmin
                  ? `
                <a href="/dashboard" class="profile-dd-item" role="menuitem" data-link>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>
                  <span>Workspace</span>
                </a>`
                  : ""
              }

              <a href="/security" class="profile-dd-item" role="menuitem" data-link>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                <span>Security & Privacy</span>
              </a>

              <a href="/settings" class="profile-dd-item" role="menuitem" data-link>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
                <span>Settings</span>
              </a>

              <div class="profile-dd-divider"></div>

              <button id="dd-logout-btn" class="profile-dd-item profile-dd-danger" type="button" role="menuitem">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
                <span>Log Out</span>
              </button>
            </div>
          </div>
          `
            : `<a href="/login" class="nav-signin-btn" data-link>Sign In</a>`
        }
      </div>
    </header>
  `;


  // Keep the bell badge in sync with unread notifications for this account.
  const notificationLink = container.querySelector(".nav-notifications-icon");
  if (notificationLink && user?.id) {
    const badge = document.createElement("span");
    badge.className = "nav-notification-badge";
    badge.hidden = true;
    badge.setAttribute("aria-hidden", "true");
    notificationLink.appendChild(badge);

    let disposed = false;
    const updateUnreadCount = async () => {
      const { count, error } = await getSupabaseClient()
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .is("read_at", null);
      if (disposed || !notificationLink.isConnected) return;
      if (error) {
        console.warn("Could not load unread notification count:", error);
        return;
      }
      const unread = Number(count || 0);
      badge.textContent = unread > 99 ? "99+" : String(unread);
      badge.hidden = unread === 0;
      badge.setAttribute("aria-hidden", unread === 0 ? "true" : "false");
      notificationLink.setAttribute("aria-label", unread
        ? "Notifications, " + unread + " unread"
        : "Notifications");
      notificationLink.setAttribute("title", unread
        ? unread + " unread notification(s)"
        : "Notifications");
    };

    updateUnreadCount();
    const channel = getSupabaseClient()
      .channel("navbar-notifications-" + user.id)
      .on("postgres_changes", {
        event: "*", schema: "public", table: "notifications",
        filter: "user_id=eq." + user.id
      }, updateUnreadCount)
      .subscribe();
    cleanupNotificationChannel = () => {
      disposed = true;
      getSupabaseClient().removeChannel(channel);
    };
  }

  renderMobileDock(user);

  container.querySelector("#nav-lang")?.addEventListener("change", (e) => onLangChange?.(e.target.value));
  container.querySelector("#nav-theme")?.addEventListener("click", () => onThemeToggle?.());

  const trigger = container.querySelector("#profile-trigger");
  const dropdown = container.querySelector("#profile-dropdown");

  if (trigger && dropdown) {
    let closeTimer = null;

    // Render the popover at the document level. This lets backdrop-filter
    // sample the actual page behind it instead of the navbar's own glass layer.
    dropdown.classList.add("profile-dropdown-portal");
    // The portal lives under body so it is not trapped by the navbar's
    // backdrop-filter stacking context. Mirror the active theme onto it.
    const syncDropdownTheme = () => {
      const themeRoot = document.querySelector("[data-theme]");
      const activeTheme = themeRoot?.getAttribute("data-theme") || document.documentElement.getAttribute("data-theme") || "light";
      dropdown.setAttribute("data-theme", activeTheme);
    };
    syncDropdownTheme();
    document.body.append(dropdown);

    const positionDropdown = () => {
      const rect = trigger.getBoundingClientRect();
      const width = Math.min(280, window.innerWidth - 24);
      const left = Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12));
      dropdown.style.left = `${left}px`;
      dropdown.style.top = `${rect.bottom + 10}px`;
      dropdown.style.width = `${width}px`;
    };

    const closeMenu = () => {
      if (dropdown.hidden || dropdown.classList.contains("is-closing")) return;
      dropdown.classList.remove("is-open");
      dropdown.classList.add("is-closing");
      trigger.setAttribute("aria-expanded", "false");
      window.clearTimeout(closeTimer);
      closeTimer = window.setTimeout(() => {
        dropdown.hidden = true;
        dropdown.classList.remove("is-closing");
      }, 190);
    };

    const openMenu = () => {
      window.clearTimeout(closeTimer);
      syncDropdownTheme();
      positionDropdown();
      dropdown.hidden = false;
      dropdown.classList.remove("is-closing");
      dropdown.classList.add("is-open");
      trigger.setAttribute("aria-expanded", "true");
    };

    const onTriggerClick = (e) => {
      e.stopPropagation();
      if (dropdown.hidden || dropdown.classList.contains("is-closing")) {
        openMenu();
      } else {
        closeMenu();
      }
    };

    const onDropdownClick = (e) => {
      if (e.target.closest("a")) closeMenu();
    };

    const onDocClick = (e) => {
      if (
        !container.querySelector(".profile-menu-wrap")?.contains(e.target) &&
        !dropdown.contains(e.target)
      ) {
        closeMenu();
      }
    };

    const onKeyDown = (e) => {
      if (e.key === "Escape") closeMenu();
    };

    trigger.addEventListener("click", onTriggerClick);
    dropdown.addEventListener("click", onDropdownClick);
    document.addEventListener("click", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", positionDropdown);
    window.addEventListener("scroll", positionDropdown, true);

    cleanupDocListeners = () => {
      document.removeEventListener("click", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", positionDropdown);
      window.removeEventListener("scroll", positionDropdown, true);
      dropdown.remove();
    };
  }

  // The profile dropdown is portalled to document.body, so bind the
  // logout action on the dropdown itself rather than querying the navbar.
  dropdown?.querySelector("#dd-logout-btn")?.addEventListener("click", () => {
    onLogout?.();
  });
}