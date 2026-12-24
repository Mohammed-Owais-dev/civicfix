let cleanupDocListeners = null;
<<<<<<< HEAD

function renderMobileDock(user) {
  const dockEl = document.querySelector("#mobile-dock-root");
  if (!dockEl) return;

  const currentPath = window.location.pathname || "/";
  const isStaffOrAdmin = ["staff", "dept_head", "admin"].includes(user?.role);

  dockEl.innerHTML = `
    <a href="/" class="dock-btn ${currentPath === "/" ? "active" : ""}" data-link>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
        <path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9.5z"/>
      </svg>
      <span>Feed</span>
    </a>

    <a href="/report" class="dock-btn ${currentPath === "/report" ? "active" : ""}" data-link>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
        <circle cx="12" cy="12" r="9"/>
        <line x1="12" y1="8" x2="12" y2="16"/>
        <line x1="8" y1="12" x2="16" y2="12"/>
      </svg>
      <span>Report</span>
    </a>

    ${
      user
        ? `
          <a href="/my-reports" class="dock-btn ${currentPath === "/my-reports" ? "active" : ""}" data-link>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
              <path d="M14 2v6h6M8 13h8M8 17h6"/>
            </svg>
            <span>Reports</span>
          </a>

          ${
            isStaffOrAdmin
              ? `
                <a href="/dashboard" class="dock-btn ${currentPath === "/dashboard" ? "active" : ""}" data-link>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                    <rect x="3" y="3" width="7" height="7"/>
                    <rect x="14" y="3" width="7" height="7"/>
                    <rect x="3" y="14" width="7" height="7"/>
                    <rect x="14" y="14" width="7" height="7"/>
                  </svg>
                  <span>Work</span>
                </a>
              `
              : `
                <a href="/profile" class="dock-btn ${currentPath === "/profile" ? "active" : ""}" data-link>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                    <circle cx="12" cy="8" r="4"/>
                    <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/>
                  </svg>
                  <span>Profile</span>
                </a>
              `
          }
        `
        : `
          <a href="/login" class="dock-btn ${currentPath === "/login" ? "active" : ""}" data-link>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/>
              <polyline points="10 17 15 12 10 7"/>
              <line x1="15" y1="12" x2="3" y2="12"/>
            </svg>
            <span>Sign In</span>
          </a>
        `
    }
  `;
}
=======
>>>>>>> origin/main

export function renderNavbar(
  container,
  { user = null, lang = "en", theme = "light", onLangChange, onThemeToggle, onLogout } = {}
) {
  if (!container || typeof container.querySelector !== "function") return;

  if (cleanupDocListeners) {
    cleanupDocListeners();
    cleanupDocListeners = null; 
  }

  const initial = (user?.full_name || user?.email || "U").trim().charAt(0).toUpperCase();
  const roleLabel = user?.role ? user.role.replace("_", " ") : "Citizen";
  const isStaffOrAdmin = ["staff", "dept_head", "admin"].includes(user?.role);

  container.innerHTML = `
    <header class="glass-nav top-navbar">
      <a href="/" class="nav-brand" data-link>
        <span class="brand-logo" aria-hidden="true">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 1 1 18 0z"/>
            <circle cx="12" cy="10" r="3"/>
          </svg>
        </span>
        <span class="brand-text">CivicFix</span>
      </a>

      <div class="nav-actions">
        <select id="nav-lang" class="nav-lang-select" aria-label="Language">
          <option value="en" ${lang === "en" ? "selected" : ""}>EN</option>
          <option value="te" ${lang === "te" ? "selected" : ""}>TE</option>
          <option value="hi" ${lang === "hi" ? "selected" : ""}>HI</option>
        </select>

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
              ${initial}
            </button>

            <div id="profile-dropdown" class="profile-dropdown glass-card" role="menu" hidden>
              <div class="profile-dd-header">
                <div class="profile-dd-avatar">${initial}</div>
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

  renderMobileDock(user);

  container.querySelector("#nav-lang")?.addEventListener("change", (e) => onLangChange?.(e.target.value));
  container.querySelector("#nav-theme")?.addEventListener("click", () => onThemeToggle?.());

  const trigger = container.querySelector("#profile-trigger");
  const dropdown = container.querySelector("#profile-dropdown");

  if (trigger && dropdown) {
    const closeMenu = () => {
      dropdown.hidden = true;
      trigger.setAttribute("aria-expanded", "false");
    };

    const onTriggerClick = (e) => {
      e.stopPropagation();
      const willOpen = dropdown.hidden;
      dropdown.hidden = !willOpen;
      trigger.setAttribute("aria-expanded", String(willOpen));
    };

    const onDropdownClick = (e) => {
      if (e.target.closest("a")) closeMenu();
    };

    const onDocClick = (e) => {
      if (!container.querySelector(".profile-menu-wrap")?.contains(e.target)) {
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

    cleanupDocListeners = () => {
      document.removeEventListener("click", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }

 git add src / components / navbar / navbar.js container.querySelector("#dd-logout-btn")?.addEventListener("click", () => {
    onLogout?.();
  });
}