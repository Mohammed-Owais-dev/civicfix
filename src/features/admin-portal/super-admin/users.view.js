import { t } from "../../../services/i18n.service.js";
import { getSupabaseClient } from "../../../services/supabase.client.js";
import { openModal, closeModal } from "../../../components/modal/modal.js";
import { showToast } from "../../../components/toast/toast.js";
import { icon } from "../../../components/icons/icons.js";
import { escapeHtml } from "../../../utils/validators.js";

export async function renderUsersView(container) {
  const supabase = getSupabaseClient();

  container.innerHTML = `
    <div class="glass-panel portal-header">
      <div>
        <h3>Team & Roles</h3>
        <p style="color:var(--text-muted); font-size:0.88rem;">Invite Staff, Department Heads, and Admins securely.</p>
      </div>
      <button class="btn btn-primary" id="open-invite-btn">${icon("userPlus", 16)} <span>${t("btn_invite_user")}</span></button>
    </div>
    <div class="glass-panel dash-table-wrap">
      <div id="users-table-slot"></div>
    </div>
  `;

  async function loadUsers() {
    const slot = container.querySelector("#users-table-slot");
    slot.innerHTML = `
      <div class="skeleton-table" style="--skeleton-columns:3" aria-hidden="true">
        <div class="skeleton-table-head"><span></span><span></span><span></span></div>
        ${Array.from({ length: 5 }, () => '<div class="skeleton-table-row"><span></span><span></span><span></span></div>').join("")}
      </div>`;
    const { data: users } = await supabase
      .from("profiles")
      .select("id, full_name, email, role, created_at")
      .order("created_at", { ascending: false });

    slot.innerHTML = `
      <table class="dash-table">
        <thead>
          <tr><th>Name</th><th>Email</th><th>Role</th></tr>
        </thead>
        <tbody>
          ${(users || [])
            .map(
              (u) => `
            <tr>
              <td><strong>${escapeHtml(u.full_name)}</strong></td>
              <td>${escapeHtml(u.email)}</td>
              <td><span class="issue-cat-pill">${escapeHtml(u.role)}</span></td>
            </tr>
          `
            )
            .join("")}
        </tbody>
      </table>
    `;
  }

  container.querySelector("#open-invite-btn")?.addEventListener("click", () => {
    openModal({
      title: t("btn_invite_user"),
      contentHtml: `
        <form id="invite-form" style="display:flex; flex-direction:column; gap:14px;">
          <div class="auth-field" style="margin:0;">
            <label for="inv-name">Full Name</label>
            <input class="glass-input" id="inv-name" required placeholder="Ravi Kumar" />
          </div>
          <div class="auth-field" style="margin:0;">
            <label for="inv-email">Work Email</label>
            <input class="glass-input" id="inv-email" type="email" required placeholder="ravi@city.gov" />
          </div>
          <div class="auth-field" style="margin:0;">
            <label for="inv-role">Role</label>
            <select class="glass-input" id="inv-role">
              <option value="city_admin">City Admin</option>\n              <option value="staff">Staff (Field Worker)</option>
              <option value="department_head">Department Head</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <div id="inv-city-fields" hidden style="display:none; flex-direction:column; gap:14px;">\n            <div class="auth-field" style="margin:0;"><label for="inv-city-name">City name</label><input class="glass-input" id="inv-city-name" placeholder="e.g. Kadapa" /></div>\n            <div class="auth-field" style="margin:0;"><label for="inv-city-state">State</label><input class="glass-input" id="inv-city-state" placeholder="e.g. Andhra Pradesh" /></div>\n          </div>\n          <button type="submit" class="btn btn-primary" style="width:100%;">Send Invite Link</button>
        </form>
      `,
      onMount(root) {
        root.querySelector("#invite-form")?.addEventListener("submit", async (e) => {
          e.preventDefault();
          try {
            const { error } = await supabase.functions.invoke("invite-user", {
              body: {
                fullName: root.querySelector("#inv-name").value,
                email: root.querySelector("#inv-email").value,
                role: root.querySelector("#inv-role").value,\n                cityName: root.querySelector("#inv-city-name")?.value.trim() || "",\n                cityState: root.querySelector("#inv-city-state")?.value.trim() || "",
              },
            });
            if (error) throw error;
            showToast("Invite sent!", "success");
            closeModal();
            await loadUsers();
          } catch (err) {
            showToast(err.message || "Could not send invite", "error");
          }
        });
      },
    });
  });

  await loadUsers();
}