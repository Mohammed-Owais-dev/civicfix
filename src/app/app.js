import { loadLocale } from "../services/i18n.service.js";
import { initCustomDropdowns } from "../components/dropdown/dropdown.js";
import { getState, setState } from "./store.js";
import { registerRoute, initRouter, navigate } from "./router.js";
import { ROLES } from "../config/constants.js";
import { renderNavbar } from "../components/navbar/navbar.js";
import { showToast } from "../components/toast/toast.js";
import { fetchCurrentProfile, signOutUser, getHomeRouteForRole } from "../features/auth/auth.service.js";
import { renderAuthView } from "../features/auth/auth.view.js";
import { renderIssuesFeedView } from "../features/issues/issues.view.js";
import { renderReportFormView } from "../features/issues/report-form.view.js";
import { renderMyReportsView } from "../features/citizen-portal/my-reports.view.js";
import { renderExploreMapView, renderNotificationsView, renderCommunityImpactView, renderHelpSupportView } from "../features/community/community.view.js";
import { renderStaffQueueView } from "../features/admin-portal/staff/assigned.view.js";
import { renderCityAdminView } from "../features/admin-portal/city-admin/city-admin.view.js";
import { renderDeptQueueView } from "../features/admin-portal/department-head/dept-queue.view.js";
import { renderAnalyticsView } from "../features/admin-portal/super-admin/analytics.view.js";
import { renderUsersView } from "../features/admin-portal/super-admin/users.view.js";
import { renderAdminCenterView } from "../features/admin-portal/super-admin/admin-center.view.js";
import { renderProfilePage, renderSecurityPage, renderSettingsPage } from "../features/account/account.view.js";


const mainEl = () => document.getElementById("main-content");

// Replace native title popups with one shared, accessible glass tooltip.
// Delegated events keep this working for content rendered after navigation.
function initMacTooltips() {
  if (document.getElementById("cf-global-tooltip")) return;

  const tooltip = document.createElement("div");
  tooltip.id = "cf-global-tooltip";
  tooltip.className = "cf-tooltip";
  tooltip.setAttribute("role", "tooltip");
  document.body.appendChild(tooltip);

  let activeTarget = null;
  let showTimer = null;

  const captureTitles = (root) => {
    if (!(root instanceof Element)) return;
    const nodes = [];
    if (root.matches("[title], button[aria-label], a[aria-label], [role='button'][aria-label], select[aria-label], input[aria-label], textarea[aria-label]")) nodes.push(root);
    nodes.push(...root.querySelectorAll("[title], button[aria-label], a[aria-label], [role='button'][aria-label], select[aria-label], input[aria-label], textarea[aria-label]"));
    nodes.forEach((node) => {
      const explicitTitle = node.getAttribute("title");
      const hasVisibleText = Boolean(node.textContent?.trim());
      const ariaLabel = node.getAttribute("aria-label");
      // Use explicit titles first. For icon-only controls, reuse their accessible
      // label so the visual tooltip and screen-reader name stay consistent.
      const value = explicitTitle?.trim() || (!hasVisibleText ? ariaLabel?.trim() : "");
      if (value) node.dataset.cfTooltip = value;
      if (explicitTitle) node.removeAttribute("title");
    });
  };

  const positionTooltip = (target) => {
    const rect = target.getBoundingClientRect();
    const centerX = Math.max(145, Math.min(window.innerWidth - 145, rect.left + rect.width / 2));
    const top = rect.top > 54 ? rect.top - 10 : rect.bottom + 10;
    tooltip.style.left = centerX + "px";
    tooltip.style.top = top + "px";
    tooltip.style.transformOrigin = rect.top > 54 ? "bottom center" : "top center";
    if (rect.top <= 54) tooltip.style.transform = "translate(-50%, 0) scale(.98)";
    else tooltip.style.transform = "translate(-50%, -100%) scale(.98)";
  };

  const hide = () => {
    clearTimeout(showTimer);
    activeTarget = null;
    tooltip.classList.remove("is-visible");
  };

  const show = (target) => {
    const value = target?.dataset?.cfTooltip;
    if (!value) return;
    activeTarget = target;
    tooltip.textContent = value;
    positionTooltip(target);
    tooltip.classList.add("is-visible");
    tooltip.style.transform = target.getBoundingClientRect().top > 54
      ? "translate(-50%, -100%) scale(1)" : "translate(-50%, 0) scale(1)";
  };

  captureTitles(document.body);
  const observer = new MutationObserver((records) => {
    records.forEach((record) => {
      if (record.type === "attributes" && record.target instanceof Element) captureTitles(record.target);
      record.addedNodes.forEach((node) => {
        if (node instanceof Element) captureTitles(node);
      });
    });
  });
  observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["title", "aria-label"] });

  document.addEventListener("pointerover", (event) => {
    const target = event.target.closest?.("[data-cf-tooltip]");
    if (!target || target === activeTarget) return;
    clearTimeout(showTimer);
    showTimer = setTimeout(() => show(target), 650);
  });
  document.addEventListener("pointerout", (event) => {
    if (activeTarget && !activeTarget.contains(event.relatedTarget)) hide();
    else if (!activeTarget) clearTimeout(showTimer);
  });
  document.addEventListener("focusin", (event) => {
    const target = event.target.closest?.("[data-cf-tooltip]");
    if (target) { clearTimeout(showTimer); show(target); }
  });
  document.addEventListener("focusout", (event) => {
    if (activeTarget && !activeTarget.contains(event.relatedTarget)) hide();
  });
  window.addEventListener("scroll", hide, true);
  window.addEventListener("resize", hide);
}


async function handleLangChange(lang) {
  await loadLocale(lang);
  setState({ lang });
  refreshChrome();
  navigate(getState().route, false);
}

function handleThemeToggle() {
  const next = getState().theme === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  setState({ theme: next });
  refreshChrome();
}

async function handleLogout() {
  try {
    await signOutUser();
  } catch {
    // ignore if offline/demo
  }
  setState({ user: null });
  refreshChrome();
  showToast("Signed out", "info");
  navigate("/");
}

function refreshChrome() {
  const navEl = document.getElementById("navbar-root");
  const state = getState();

  if (navEl && typeof navEl.querySelector === "function") {
    renderNavbar(navEl, {
      user: state.user || null,
      lang: state.lang || "en",
      theme: state.theme || "light",
      onLangChange: handleLangChange,
      onThemeToggle: handleThemeToggle,
      onLogout: handleLogout,
    });
  }
}

async function renderDashboard() {
  const { user } = getState();
  const root = mainEl();

  if (user.role === ROLES.STAFF) {
    await renderStaffQueueView(root);
    return;
  }

  if (user.role === ROLES.DEPT_HEAD) {
    await renderDeptQueueView(root);
    return;
  }

  if (user.role === ROLES.CITY_ADMIN) {
    await renderCityAdminView(root);
    return;
  }

  // Super Admin workspace — macOS-inspired segmented glass navigation.
  root.innerHTML = `
    <section class="admin-workspace animate-fade-up">
      <header class="admin-workspace-head">
        <div class="admin-heading-copy">
          <span class="admin-eyebrow">CIVICFIX CONTROL CENTRE</span>
          <h1>Administration</h1>
          <p>Manage your civic platform from one secure workspace.</p>
        </div>
        <div class="admin-live-pill"><span></span> Admin workspace</div>
      </header>
      <nav class="admin-nav-shell" aria-label="Admin sections">
        <div class="admin-nav-scroll">
          <button class="admin-nav-item active" data-tab="overview">Overview</button>
          <button class="admin-nav-item" data-tab="users">People</button>
          <button class="admin-nav-item" data-tab="departments">Departments</button>
          <button class="admin-nav-item" data-tab="activity">Activity</button>
          <button class="admin-nav-item" data-tab="notifications">Messaging</button>
        </div>
      </nav>
      <div id="admin-tab-content" class="admin-content-stage"></div>
    </section>
  `;

  const slot = root.querySelector("#admin-tab-content");
  let activeTab = "overview";
  const drawTab = async (tab) => {
    activeTab = tab;
    root.querySelectorAll("[data-tab]").forEach((b) => {
      const active = b.dataset.tab === tab;
      b.classList.toggle("active", active);
      b.setAttribute("aria-current", active ? "page" : "false");
    });
    slot.innerHTML = '<div class="admin-loading-surface"><span class="admin-loading-spinner"></span><span>Loading workspace…</span></div>';
    if (tab === "overview") {
      slot.innerHTML = '<div id="kpi-slot"></div><div id="queue-slot"></div>';
      await renderAnalyticsView(slot.querySelector("#kpi-slot"));
      if (activeTab === tab) await renderDeptQueueView(slot.querySelector("#queue-slot"));
    } else if (tab === "users") {
      await renderUsersView(slot);
    } else {
      await renderAdminCenterView(slot, tab);
    }
  };

  root.querySelectorAll("[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => drawTab(btn.dataset.tab));
  });
  await drawTab("overview");
}

async function bootstrap() {
  initCustomDropdowns(document);
  initMacTooltips();
  // 1. Apply saved theme & language and render shell immediately
  const theme = getState().theme;
  document.documentElement.setAttribute("data-theme", theme);
  await loadLocale(getState().lang);

  registerRoute("/", () => {
    refreshChrome();
    const { user } = getState();
    // Internal CivicFix roles should land in their role-specific workspace.
    if (user && [ROLES.STAFF, ROLES.DEPT_HEAD, ROLES.CITY_ADMIN, ROLES.ADMIN].includes(user.role)) {
      navigate("/dashboard", false);
      return;
    }
    renderIssuesFeedView(mainEl());
  });

  registerRoute("/report", () => {
    refreshChrome();
    renderReportFormView(mainEl());
  }, [ROLES.CITIZEN, ROLES.STAFF, ROLES.DEPT_HEAD, ROLES.CITY_ADMIN, ROLES.ADMIN]);

  registerRoute("/explore-map", () => {
    refreshChrome();
    renderExploreMapView(mainEl());
  });

  registerRoute("/notifications", () => {
    refreshChrome();
    renderNotificationsView(mainEl());
  }, [ROLES.CITIZEN, ROLES.STAFF, ROLES.DEPT_HEAD, ROLES.CITY_ADMIN, ROLES.ADMIN]);

  registerRoute("/community-impact", () => {
    refreshChrome();
    renderCommunityImpactView(mainEl());
  });

  registerRoute("/help", () => {
    refreshChrome();
    renderHelpSupportView(mainEl());
  });

  registerRoute("/login", () => {
    refreshChrome();
    renderAuthView(mainEl(), (profile) => {
      setState({ user: profile });
      refreshChrome();
    }, "login");
  });

  registerRoute(
    "/my-reports",
    () => {
      refreshChrome();
      renderMyReportsView(mainEl());
    },
    [ROLES.CITIZEN, ROLES.STAFF, ROLES.DEPT_HEAD, ROLES.CITY_ADMIN, ROLES.ADMIN]
  );

  registerRoute(
    "/dashboard",
    () => {
      refreshChrome();
      renderDashboard();
    },
    [ROLES.STAFF, ROLES.DEPT_HEAD, ROLES.CITY_ADMIN, ROLES.ADMIN]
  );

  registerRoute("/profile", () => {
    refreshChrome();
    renderProfilePage(mainEl());
  }, [ROLES.CITIZEN, ROLES.STAFF, ROLES.DEPT_HEAD, ROLES.CITY_ADMIN, ROLES.ADMIN]);

  registerRoute("/security", () => {
    refreshChrome();
    renderSecurityPage(mainEl());
  }, [ROLES.CITIZEN, ROLES.STAFF, ROLES.DEPT_HEAD, ROLES.CITY_ADMIN, ROLES.ADMIN]);

  registerRoute("/settings", () => {
    refreshChrome();
    renderSettingsPage(mainEl());
  }, [ROLES.CITIZEN, ROLES.STAFF, ROLES.DEPT_HEAD, ROLES.CITY_ADMIN, ROLES.ADMIN]);

  document.addEventListener("civicfix:refresh-chrome", refreshChrome);

  // Restore the Supabase session before routing so signed-in users are not
  // incorrectly redirected to login when opening a private URL directly.
  try {
    const profile = await fetchCurrentProfile();
    if (profile) setState({ user: profile });
  } catch {
    // Continue as a signed-out visitor if session restoration fails.
  }

  refreshChrome();
  initRouter();

  // OAuth returns to /login. After Supabase restores the session, open the user workspace.
  if (getState().user && window.location.pathname.split("?")[0].replace(/\/$/, "") === "/login") {
    navigate(getHomeRouteForRole(getState().user.role), false);
  }
}

bootstrap();