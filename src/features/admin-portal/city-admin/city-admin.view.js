import { getState } from "../../../app/store.js";
import { getSupabaseClient } from "../../../services/supabase.client.js";
import { escapeHtml } from "../../../utils/validators.js";

const safe = (value) => escapeHtml(value == null || value === "" ? "—" : String(value));
const dateLabel = (value) => value ? new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "—";

export async function renderCityAdminView(container) {
  const { user } = getState();
  const supabase = getSupabaseClient();
  container.innerHTML = `
    <section class="city-admin-workspace animate-fade-up">
      <header class="city-admin-header"><div><span class="admin-eyebrow">CITY OPERATIONS</span><h1>City Administration</h1><p id="city-admin-subtitle">Loading your city workspace…</p></div><span class="city-admin-live"><i></i> City workspace</span></header>
      <nav class="city-admin-nav" aria-label="City administration sections">
        <button class="active" data-city-tab="overview">Overview</button><button data-city-tab="departments">Departments</button><button data-city-tab="team">People</button><button data-city-tab="complaints">Complaints</button><button data-city-tab="analytics">Analytics</button>
      </nav>
      <div id="city-admin-content"><div class="admin-loading-surface">Loading city information…</div></div>
    </section>`;
  const slot = container.querySelector("#city-admin-content");
  const cityId = user?.city_id;
  if (!cityId) {
    container.querySelector("#city-admin-subtitle").textContent = "City assignment required";
    slot.innerHTML = '<div class="city-admin-empty"><span class="city-admin-empty-icon">⌖</span><h2>Your account is not assigned to a city yet</h2><p>Ask the Super Admin to assign a city to your City Admin account. City information and operational records will appear here after assignment.</p></div>';
    return;
  }

  const [cityResult, deptResult, peopleResult, issueResult] = await Promise.all([
    supabase.from("cities").select("id,name,state").eq("id", cityId).maybeSingle(),
    supabase.from("departments").select("id,name,category_key").eq("city_id", cityId).order("name"),
    supabase.from("profiles").select("id,full_name,email,role,department_id").eq("city_id", cityId).order("full_name"),
    supabase.from("issues").select("id,title,category,status,created_at,department_id").eq("city_id", cityId).order("created_at", { ascending: false }).limit(500)
  ]);
  if (cityResult.error || !cityResult.data) {
    slot.innerHTML = '<div class="city-admin-empty"><h2>City information unavailable</h2><p>Check the city assignment and database access policies with the Super Admin.</p></div>';
    return;
  }
  const city = cityResult.data;
  const departments = deptResult.data || [];
  const people = peopleResult.data || [];
  const issues = issueResult.data || [];
  const heads = people.filter((p) => p.role === "department_head");
  const staff = people.filter((p) => p.role === "staff");
  const citizens = people.filter((p) => p.role === "citizen");
  const statusCount = (status) => issues.filter((i) => i.status === status).length;
  const deptName = (id) => departments.find((d) => d.id === id)?.name || "Unassigned";
  container.querySelector("#city-admin-subtitle").textContent = [city.name, city.state].filter(Boolean).join(", ");

  const metrics = () => `
    <div class="city-admin-metrics">
      <article class="city-admin-metric"><span class="city-admin-metric-icon">▤</span><div><strong>${issues.length}</strong><span>Total complaints</span></div></article>
      <article class="city-admin-metric is-warning"><span class="city-admin-metric-icon">◷</span><div><strong>${statusCount("open")}</strong><span>Pending review</span></div></article>
      <article class="city-admin-metric is-info"><span class="city-admin-metric-icon">↗</span><div><strong>${statusCount("in_progress")}</strong><span>In progress</span></div></article>
      <article class="city-admin-metric is-success"><span class="city-admin-metric-icon">✓</span><div><strong>${statusCount("resolved")}</strong><span>Resolved</span></div></article>
    </div>`;

  const renderers = {
    overview() {
      slot.innerHTML = `
        <div class="city-admin-section-heading"><div><span class="admin-eyebrow">CITY SNAPSHOT</span><h2>Welcome, ${safe(user.full_name || "City Admin")}</h2><p>Latest operational overview for ${safe(city.name)}.</p></div></div>
        ${metrics()}
        <div class="city-admin-overview-grid">
          <section class="city-admin-panel"><div class="city-admin-panel-head"><div><h3>Department overview</h3><p>Departments registered in your city</p></div><button class="city-admin-text-button" data-open-tab="departments">View all</button></div>
            ${departments.length ? departments.map((d) => { const members = people.filter((p) => p.department_id === d.id); return `<div class="city-admin-dept-row"><span class="city-admin-dept-symbol">▦</span><div class="city-admin-dept-copy"><strong>${safe(d.name)}</strong><small>${members.filter((p) => p.role === "department_head").length} heads · ${members.filter((p) => p.role === "staff").length} staff</small></div><span class="city-admin-dept-total">${members.length}</span></div>`; }).join("") : '<p class="city-admin-empty-note">No departments are assigned to this city yet.</p>'}
          </section>
          <section class="city-admin-panel"><div class="city-admin-panel-head"><div><h3>Recent complaints</h3><p>Latest reports from your city</p></div><button class="city-admin-text-button" data-open-tab="complaints">View all</button></div>
            ${issues.length ? issues.slice(0,5).map((i) => `<div class="city-admin-issue-row"><div class="city-admin-issue-copy"><strong>${safe(i.title)}</strong><small>${safe(deptName(i.department_id))} · ${dateLabel(i.created_at)}</small></div><span class="city-admin-status status-${safe(i.status)}">${safe((i.status || "open").replaceAll("_"," "))}</span></div>`).join("") : '<p class="city-admin-empty-note">No complaints recorded for this city.</p>'}
          </section>
        </div>
        <section class="city-admin-panel city-admin-people-strip"><div><h3>City team</h3><p>People assigned to this city</p></div><div class="city-admin-team-counts"><span><strong>${heads.length}</strong> Department Heads</span><span><strong>${staff.length}</strong> Staff</span><span><strong>${citizens.length}</strong> Citizens</span></div></section>`;
    },
    departments() {
      slot.innerHTML = `<div class="city-admin-section-heading"><div><span class="admin-eyebrow">ORGANISATION</span><h2>Departments</h2><p>Departments registered under ${safe(city.name)}.</p></div></div><div class="city-admin-card-grid">${departments.length ? departments.map((d) => { const members = people.filter((p) => p.department_id === d.id); const head = members.find((p) => p.role === "department_head"); return `<article class="city-admin-department-card"><div class="city-admin-dept-card-top"><span class="city-admin-dept-symbol">▦</span><span class="city-admin-dept-total">${members.length} members</span></div><h3>${safe(d.name)}</h3><p>${safe(d.category_key || "General department")}</p><div class="city-admin-dept-lead"><span>Department Head</span><strong>${safe(head?.full_name || "Not assigned")}</strong></div><div class="city-admin-dept-card-foot">${members.filter((p) => p.role === "staff").length} staff members</div></article>`; }).join("") : '<div class="city-admin-empty">No departments found for this city.</div>'}</div>`;
    },
    team() {
      const team = people.filter((p) => p.role !== "citizen");
      slot.innerHTML = `<div class="city-admin-section-heading"><div><span class="admin-eyebrow">CITY DIRECTORY</span><h2>People & teams</h2><p>Department Heads and staff assigned to ${safe(city.name)}.</p></div></div><div class="city-admin-panel city-admin-table-wrap"><table class="city-admin-table"><thead><tr><th>Name</th><th>Role</th><th>Department</th><th>Email</th></tr></thead><tbody>${team.length ? team.map((p) => `<tr><td><strong>${safe(p.full_name)}</strong></td><td><span class="city-admin-role">${p.role === "department_head" ? "Department Head" : "Staff"}</span></td><td>${safe(deptName(p.department_id))}</td><td>${safe(p.email)}</td></tr>`).join("") : '<tr><td colspan="4">No department team members found.</td></tr>'}</tbody></table></div>`;
    },
    complaints() {
      slot.innerHTML = `<div class="city-admin-section-heading"><div><span class="admin-eyebrow">CITY SERVICE REQUESTS</span><h2>Complaints</h2><p>Monitor complaints linked to ${safe(city.name)}.</p></div></div><div class="city-admin-panel city-admin-table-wrap"><table class="city-admin-table"><thead><tr><th>Complaint</th><th>Department</th><th>Status</th><th>Submitted</th></tr></thead><tbody>${issues.length ? issues.map((i) => `<tr><td><strong>${safe(i.title)}</strong></td><td>${safe(deptName(i.department_id))}</td><td><span class="city-admin-status status-${safe(i.status)}">${safe((i.status || "open").replaceAll("_"," "))}</span></td><td>${dateLabel(i.created_at)}</td></tr>`).join("") : '<tr><td colspan="4">No complaints found for this city.</td></tr>'}</tbody></table></div>`;
    },
    analytics() {
      const total = issues.length || 1;
      const rows = [{label:"Open",value:statusCount("open")},{label:"Verified",value:statusCount("verified")},{label:"In progress",value:statusCount("in_progress")},{label:"Resolved",value:statusCount("resolved")},{label:"Rejected",value:statusCount("rejected")}];
      slot.innerHTML = `<div class="city-admin-section-heading"><div><span class="admin-eyebrow">PERFORMANCE</span><h2>City analytics</h2><p>Complaint distribution and team summary.</p></div></div><div class="city-admin-analytics-grid"><section class="city-admin-panel"><h3>Complaint status</h3><p class="city-admin-panel-subtitle">Current distribution across city complaints</p>${rows.map((r) => `<div class="city-admin-bar-row"><div><strong>${r.label}</strong><span>${r.value}</span></div><div class="city-admin-bar-track"><i style="width:${Math.round(r.value/total*100)}%"></i></div></div>`).join("")}</section><section class="city-admin-panel"><h3>People summary</h3><p class="city-admin-panel-subtitle">Accounts assigned to this city</p><div class="city-admin-summary-number">${heads.length}<span>Department Heads</span></div><div class="city-admin-summary-number">${staff.length}<span>Department Staff</span></div><div class="city-admin-summary-number">${citizens.length}<span>Citizens</span></div></section></div>`;
    }
  };

  container.querySelectorAll("[data-city-tab]").forEach((button) => button.addEventListener("click", () => {
    container.querySelectorAll("[data-city-tab]").forEach((item) => item.classList.toggle("active", item === button));
    renderers[button.dataset.cityTab]();
  }));
  slot.addEventListener("click", (event) => {
    const button = event.target.closest("[data-open-tab]");
    if (!button) return;
    container.querySelectorAll("[data-city-tab]").forEach((item) => item.classList.toggle("active", item.dataset.cityTab === button.dataset.openTab));
    renderers[button.dataset.openTab]();
  });
  renderers.overview();
}
