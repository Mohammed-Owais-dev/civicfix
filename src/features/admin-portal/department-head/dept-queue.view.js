import { t, getLang } from "../../../services/i18n.service.js";
import { getState } from "../../../app/store.js";
import { getSupabaseClient } from "../../../services/supabase.client.js";
import { fetchIssues, updateIssueStatus } from "../../issues/issues.api.js";
import { showToast } from "../../../components/toast/toast.js";
import { openModal, closeModal } from "../../../components/modal/modal.js";
import { escapeHtml } from "../../../utils/validators.js";
import { formatDate } from "../../../utils/formatters.js";

export async function renderDeptQueueView(container) {
  const { user } = getState();
  const supabase = getSupabaseClient();

  container.innerHTML = `
    <section class="animate-fade-up">
      <div class="glass-panel portal-header">
        <div>
          <h2>Department Queue</h2>
          <p style="color:var(--text-muted); font-size:0.9rem;">Review complaints routed by your City Admin, assign staff and track department progress.</p>
        </div>
        <button type="button" class="btn btn-primary" id="dept-invite-staff">Invite staff</button>
      </div>
      <div class="glass-panel dash-table-wrap">
        <div id="dept-table-slot"></div>
      </div>
    </section>
  `;

  container.querySelector("#dept-invite-staff")?.addEventListener("click", () => {
    if (!user.department_id) {
      showToast("Your account must be assigned to a department first.", "error");
      return;
    }
    openModal({
      title: "Invite department staff",
      contentHtml: '<form id="dept-staff-invite-form" class="city-admin-modal-form"><p class="city-admin-panel-subtitle">Invite a staff member to your department. They will only be able to access complaints assigned to this department and to them.</p><label>Full name<input class="glass-input" name="fullName" required placeholder="Staff member name"></label><label>Work email<input class="glass-input" name="email" type="email" required placeholder="staff@example.com"></label><button class="btn btn-primary" type="submit">Send staff invitation</button></form>',
      onMount(root) {
        root.querySelector("form").addEventListener("submit", async (event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const button = form.querySelector("button[type=submit]");
          button.disabled = true;
          try {
            const { data, error } = await supabase.functions.invoke("invite-user", {
              body: { fullName: form.elements.fullName.value.trim(), email: form.elements.email.value.trim(), role: "staff" },
            });
            if (error) {
              let message = error.message;
              try {
                const payload = await error.context?.clone?.().json?.();
                if (payload?.error) message = payload.error;
              } catch {}
              throw new Error(message);
            }
            showToast(data?.existingUser ? "Existing account assigned to your department." : "Staff invitation sent.", "success");
            closeModal();
            await load();
          } catch (error) {
            showToast(error.message || "Could not invite staff.", "error");
          } finally {
            button.disabled = false;
          }
        });
      },
    });
  });

  async function load() {
    const slot = container.querySelector("#dept-table-slot");
    if (!user.department_id) {
      slot.innerHTML = `<div class="city-admin-empty"><h3>Department assignment required</h3><p>Your account has not been assigned to a department yet. Ask the Super Admin to assign your Department Head account to the correct department.</p></div>`;
      return;
    }
    slot.innerHTML = `
      <div class="skeleton-table" style="--skeleton-columns:4" aria-hidden="true">
        <div class="skeleton-table-head"><span></span><span></span><span></span><span></span></div>
        ${Array.from({ length: 5 }, () => '<div class="skeleton-table-row"><span></span><span></span><span></span><span></span></div>').join("")}
      </div>`;
    const [issues, { data: staffRows }] = await Promise.all([
      fetchIssues({ departmentId: user.department_id }),
      supabase.from("profiles").select("id, full_name, email").eq("role", "staff").eq("department_id", user.department_id),
    ]);

    const staffList = staffRows || [];
    if (!issues.length) {
      slot.innerHTML = `<p style="padding:20px; text-align:center; color:var(--text-muted);">No issues in this queue.</p>`;
      return;
    }

    slot.innerHTML = `
      <table class="dash-table">
        <thead>
          <tr><th>Issue</th><th>Status</th><th>Assigned Staff</th><th>Date</th></tr>
        </thead>
        <tbody>
          ${issues
            .map(
              (i) => `
            <tr>
              <td><strong>${escapeHtml(i.title)}</strong></td>
              <td>
                <select class="glass-input" data-status-for="${i.id}" style="padding:6px 10px; font-size:0.82rem;">
                  ${["open", "verified", "in_progress", "resolved", "rejected"]
                    .map((s) => `<option value="${s}" ${i.status === s ? "selected" : ""}>${t("status_" + s)}</option>`)
                    .join("")}
                </select>
              </td>
              <td>
                <select class="glass-input" data-assign-for="${i.id}" style="padding:6px 10px; font-size:0.82rem;">
                  <option value="">Unassigned</option>
                  ${staffList
                    .map((st) => `<option value="${st.id}" ${i.assigned_staff_id === st.id ? "selected" : ""}>${escapeHtml(st.full_name)}</option>`)
                    .join("")}
                </select>
              </td>
              <td>${formatDate(i.created_at, getLang())}</td>
            </tr>
          `
            )
            .join("")}
        </tbody>
      </table>
    `;

    slot.querySelectorAll("[data-status-for]").forEach((sel) => {
      sel.addEventListener("change", async () => {
        try {
          await updateIssueStatus({ issueId: sel.dataset.statusFor, status: sel.value });
          showToast("Status updated", "success");
        } catch (err) {
          showToast(err.message, "error");
        }
      });
    });

    slot.querySelectorAll("[data-assign-for]").forEach((sel) => {
      sel.addEventListener("change", async () => {
        try {
          const issue = issues.find((x) => x.id === sel.dataset.assignFor);
          await updateIssueStatus({
            issueId: issue.id,
            status: issue.status === "open" ? "in_progress" : issue.status,
            assignedStaffId: sel.value || null,
          });
          showToast("Staff assigned", "success");
        } catch (err) {
          showToast(err.message, "error");
        }
      });
    });
  }

  await load();
}