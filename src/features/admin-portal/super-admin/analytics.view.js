import { fetchIssues } from "../../issues/issues.api.js";

export async function renderAnalyticsView(container) {
  const issues = await fetchIssues();
  const total = issues.length;
  const open = issues.filter((i) => i.status === "open").length;
  const inProgress = issues.filter((i) => i.status === "in_progress" || i.status === "verified").length;
  const resolved = issues.filter((i) => i.status === "resolved").length;

  container.innerHTML = `
    <div class="kpi-grid animate-fade-up">
      <div class="glass-card kpi-card">
        <span class="kpi-label">Total Reports</span>
        <span class="kpi-value">${total}</span>
      </div>
      <div class="glass-card kpi-card">
        <span class="kpi-label">Open</span>
        <span class="kpi-value" style="color:var(--color-danger);">${open}</span>
      </div>
      <div class="glass-card kpi-card">
        <span class="kpi-label">In Progress</span>
        <span class="kpi-value" style="color:var(--color-warning);">${inProgress}</span>
      </div>
      <div class="glass-card kpi-card">
        <span class="kpi-label">Resolved</span>
        <span class="kpi-value" style="color:var(--color-success);">${resolved}</span>
      </div>
    </div>
  `;
}