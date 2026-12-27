import { loadLocale } from "../services/i18n.service.js";
import { initCustomDropdowns } from "../components/dropdown/dropdown.js";
import { getState, setState } from "./store.js";
import { registerRoute, initRouter, navigate } from "./router.js";
import { ROLES } from "../config/constants.js";
import { renderNavbar } from "../components/navbar/navbar.js";
import { showToast } from "../components/toast/toast.js";
import { fetchCurrentProfile, signOutUser } from "../features/auth/auth.service.js";
import { renderAuthView } from "../features/auth/auth.view.js";
import { renderIssuesFeedView } from "../features/issues/issues.view.js";
import { renderReportFormView } from "../features/issues/report-form.view.js";
import { renderMyReportsView } from "../features/citizen-portal/my-reports.view.js";
import { renderExploreMapView, renderNotificationsView, renderCommunityImpactView, renderHelpSupportView } from "../features/community/community.view.js";
import { renderStaffQueueView } from "../features/admin-portal/staff/assigned.view.js";
import { renderDeptQueueView } from "../features/admin-portal/department-head/dept-queue.view.js";
import { renderAnalyticsView } from "../features/admin-portal/super-admin/analytics.view.js";
import { renderUsersView } from "../features/admin-portal/super-admin/users.view.js";
import { renderProfilePage, renderSecurityPage, renderSettingsPage } from "../features/account/account.view.js";

const mainEl = () => document.getElementById("main-content");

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

  // Super Admin workspace with tabs
  root.innerHTML = `
    <section class="animate-fade-up">
      <div class="dash-tabs">
        <button class="dash-tab active" data-tab="overview">Analytics & Queue</button>
        <button class="dash-tab" data-tab="users">Team & Invites</button>
      </div>
      <div id="admin-tab-content"></div>
    </section>
  `;

  const slot = root.querySelector("#admin-tab-content");
  const drawTab = async (tab) => {
    root.querySelectorAll("[data-tab]").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
    if (tab === "overview") {
      slot.innerHTML = `<div id="kpi-slot"></div><div id="queue-slot"></div>`;
      await renderAnalyticsView(slot.querySelector("#kpi-slot"));
      await renderDeptQueueView(slot.querySelector("#queue-slot"));
    } else {
      await renderUsersView(slot);
    }
  };

  root.querySelectorAll("[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => drawTab(btn.dataset.tab));
  });
  await drawTab("overview");
}

async function bootstrap() {
  initCustomDropdowns(document);
  // 1. Apply saved theme & language and render shell immediately
  const theme = getState().theme;
  document.documentElement.setAttribute("data-theme", theme);
  await loadLocale(getState().lang);

  registerRoute("/", () => {
    refreshChrome();
    renderIssuesFeedView(mainEl());
  });

  registerRoute("/report", () => {
    refreshChrome();
    renderReportFormView(mainEl());
  }, [ROLES.CITIZEN, ROLES.STAFF, ROLES.DEPT_HEAD, ROLES.ADMIN]);

  registerRoute("/explore-map", () => {
    refreshChrome();
    renderExploreMapView(mainEl());
  });

  registerRoute("/notifications", () => {
    refreshChrome();
    renderNotificationsView(mainEl());
  }, [ROLES.CITIZEN, ROLES.STAFF, ROLES.DEPT_HEAD, ROLES.ADMIN]);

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
    [ROLES.CITIZEN, ROLES.STAFF, ROLES.DEPT_HEAD, ROLES.ADMIN]
  );

  registerRoute(
    "/dashboard",
    () => {
      refreshChrome();
      renderDashboard();
    },
    [ROLES.STAFF, ROLES.DEPT_HEAD, ROLES.ADMIN]
  );

  registerRoute("/profile", () => {
    refreshChrome();
    renderProfilePage(mainEl());
  }, [ROLES.CITIZEN, ROLES.STAFF, ROLES.DEPT_HEAD, ROLES.ADMIN]);

  registerRoute("/security", () => {
    refreshChrome();
    renderSecurityPage(mainEl());
  }, [ROLES.CITIZEN, ROLES.STAFF, ROLES.DEPT_HEAD, ROLES.ADMIN]);

  registerRoute("/settings", () => {
    refreshChrome();
    renderSettingsPage(mainEl());
  }, [ROLES.CITIZEN, ROLES.STAFF, ROLES.DEPT_HEAD, ROLES.ADMIN]);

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
}

bootstrap();