// src/features/citizen-portal/my-reports.view.js
import { t } from "../../services/i18n.service.js";
import { getState } from "../../app/store.js";
import { navigate } from "../../app/router.js";
import { fetchIssues } from "../issues/issues.api.js";
import { renderIssueCardHtml, renderIssueSkeletonCards, openIssueDetail } from "../issues/issues.view.js";
import { icon } from "../../components/icons/icons.js";

export async function renderMyReportsView(container) {
  const { user } = getState();
  if (!user) {
    navigate("/login");
    return;
  }

  container.innerHTML = `
    <section class="animate-fade-up">
      <div class="glass-panel portal-header">
        <div>
          <h2>${t("nav_my_reports")}</h2>
          <p style="color:var(--text-muted); font-size:0.9rem;">Track status updates on your submitted issues.</p>
        </div>
        <button class="btn btn-primary" id="new-report-cta">${icon("plusCircle", 16)} <span>${t("nav_report")}</span></button>
      </div>
      <div id="my-reports-grid" class="grid-3"></div>
    </section>
  `;

  container.querySelector("#new-report-cta")?.addEventListener("click", () => navigate("/report"));
  container.querySelector("#my-reports-grid").innerHTML = renderIssueSkeletonCards(6);

  const load = async () => {
    const issues = await fetchIssues({ reporterId: user.id });
    const grid = container.querySelector("#my-reports-grid");
    if (!issues.length) {
      grid.innerHTML = `<div class="glass-panel" style="grid-column:1/-1; padding:32px; text-align:center; color:var(--text-muted);">You haven't submitted any reports yet.</div>`;
      return;
    }
    grid.innerHTML = issues.map(renderIssueCardHtml).join("");
    grid.querySelectorAll("[data-issue-id]").forEach((card) => {
      card.addEventListener("click", () => {
        const found = issues.find((i) => i.id === card.dataset.issueId);
        if (found) openIssueDetail(found, load);
      });
    });
  };

  await load();
}