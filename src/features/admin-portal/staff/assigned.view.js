import { t, getLang } from "../../../services/i18n.service.js";
import { getState } from "../../../app/store.js";
import { fetchIssues, updateIssueStatus } from "../../issues/issues.api.js";
import { openModal, closeModal } from "../../../components/modal/modal.js";
import { showToast } from "../../../components/toast/toast.js";
import { icon } from "../../../components/icons/icons.js";
import { escapeHtml } from "../../../utils/validators.js";
import { formatDate } from "../../../utils/formatters.js";

export async function renderStaffQueueView(container) {
  const { user } = getState();

  container.innerHTML = `
    <section class="animate-fade-up">
      <div class="glass-panel portal-header">
        <div>
          <h2>Assigned Field Queue</h2>
          <p style="color:var(--text-muted); font-size:0.9rem;">Update progress and upload proof of work.</p>
        </div>
      </div>
      <div class="glass-panel dash-table-wrap">
        <div id="staff-list"></div>
      </div>
    </section>
  `;

  async function load() {
    const list = container.querySelector("#staff-list");
    list.innerHTML = `
      <div class="skeleton-table" aria-hidden="true">
        <div class="skeleton-table-head"><span></span><span></span><span></span><span></span><span></span></div>
        ${Array.from({ length: 5 }, () => '<div class="skeleton-table-row"><span></span><span></span><span></span><span></span><span></span></div>').join("")}
      </div>`;
    const issues = await fetchIssues({ assignedStaffId: user.id });
    if (!issues.length) {
      list.innerHTML = `<p style="padding:20px; text-align:center; color:var(--text-muted);">No tickets assigned to you right now.</p>`;
      return;
    }

    list.innerHTML = `
      <table class="dash-table">
        <thead>
          <tr><th>Issue</th><th>Category</th><th>Status</th><th>Reported</th><th>Action</th></tr>
        </thead>
        <tbody>
          ${issues
            .map(
              (i) => `
            <tr>
              <td><strong>${escapeHtml(i.title)}</strong></td>
              <td>${t("cat_" + i.category)}</td>
              <td><span class="badge badge-${i.status}">${t("status_" + i.status)}</span></td>
              <td>${formatDate(i.created_at, getLang())}</td>
              <td>
                <button class="btn btn-glass" data-manage="${i.id}" style="padding:6px 12px; font-size:0.82rem;">Update</button>
              </td>
            </tr>
          `
            )
            .join("")}
        </tbody>
      </table>
    `;

    list.querySelectorAll("[data-manage]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const issue = issues.find((x) => x.id === btn.dataset.manage);
        if (issue) openStaffUpdateModal(issue, load);
      });
    });
  }

  await load();
}

function openStaffUpdateModal(issue, onSaved) {
  let afterFile = null;

  openModal({
    title: `Update: ${escapeHtml(issue.title)}`,
    contentHtml: `
      <form id="staff-update-form" style="display:flex; flex-direction:column; gap:14px;">
        <div class="auth-field" style="margin:0;">
          <label for="st-status">Status</label>
          <select class="glass-input" id="st-status">
            <option value="in_progress" ${issue.status === "in_progress" ? "selected" : ""}>${t("status_in_progress")}</option>
            <option value="resolved" ${issue.status === "resolved" ? "selected" : ""}>${t("status_resolved")}</option>
          </select>
        </div>

        <div class="auth-field" style="margin:0;">
          <label for="st-note">Resolution Note</label>
          <textarea class="glass-input" id="st-note" rows="3" placeholder="Explain what was repaired...">${escapeHtml(issue.resolution_note || "")}</textarea>
        </div>

        <label for="st-photo" class="photo-drop">
          ${icon("camera", 22)}
          <span id="st-photo-label" style="font-size:0.85rem; font-weight:700;">Attach After Photo (Proof of Work)</span>
          <input id="st-photo" type="file" accept="image/*" hidden />
        </label>

        <button type="submit" class="btn btn-primary" style="width:100%;">Save Update</button>
      </form>
    `,
    onMount(root) {
      root.querySelector("#st-photo")?.addEventListener("change", (e) => {
        afterFile = e.target.files?.[0] || null;
        root.querySelector("#st-photo-label").textContent = afterFile ? afterFile.name : "Attach After Photo (Proof of Work)";
      });

      root.querySelector("#staff-update-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
          await updateIssueStatus({
            issueId: issue.id,
            status: root.querySelector("#st-status").value,
            resolutionNote: root.querySelector("#st-note").value,
            afterPhotoFile: afterFile,
          });
          showToast("Ticket updated", "success");
          closeModal();
          await onSaved();
        } catch (err) {
          showToast(err.message, "error");
        }
      });
    },
  });
}