import { getSupabaseClient } from "../../../services/supabase.client.js";
import { escapeHtml } from "../../../utils/validators.js";

const formatDate = (value) => value ? new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "—";
const safe = (value) => escapeHtml(value == null || value === "" ? "—" : String(value));

export async function renderAdminCenterView(container, section) {
  const supabase = getSupabaseClient();
  if (section === "departments") return renderDepartments(container, supabase);
  if (section === "activity") return renderActivity(container, supabase);
  if (section === "notifications") return renderNotifications(container, supabase);
}

async function renderDepartments(container, supabase) {
  container.innerHTML = '<div class="admin-section-intro"><div><span class="admin-eyebrow">ORGANISATION</span><h2>Departments</h2><p>Department directory and team allocation.</p></div></div><div class="admin-data-grid" id="admin-departments-grid"><div class="admin-loading-surface">Loading departments…</div></div>';
  const [deptResult, peopleResult] = await Promise.all([
    supabase.from("departments").select("id,name,category_key,created_at").order("name"),
    supabase.from("profiles").select("id,department_id,role")
  ]);
  const slot = container.querySelector("#admin-departments-grid");
  if (deptResult.error) {
    slot.innerHTML = '<div class="admin-empty-state">Departments could not be loaded. Check the admin access policy and try again.</div>';
    return;
  }
  const people = peopleResult.data || [];
  const departments = deptResult.data || [];
  slot.innerHTML = departments.length ? departments.map((d) => {
    const members = people.filter((p) => p.department_id === d.id);
    const heads = members.filter((p) => p.role === "department_head").length;
    const staff = members.filter((p) => p.role === "staff").length;
    return '<article class="admin-info-card"><div class="admin-info-card-top"><span class="admin-dept-mark">▦</span><span class="admin-count-chip">' + members.length + ' members</span></div><h3>' + safe(d.name) + '</h3><p>' + safe(d.category_key || "General department") + '</p><div class="admin-card-metrics"><span><strong>' + heads + '</strong> Heads</span><span><strong>' + staff + '</strong> Staff</span></div></article>';
  }).join("") : '<div class="admin-empty-state">No departments are available yet.</div>';
}

async function renderActivity(container, supabase) {
  container.innerHTML = '<div class="admin-section-intro"><div><span class="admin-eyebrow">RECENT RECORDS</span><h2>Activity overview</h2><p>Recent account registrations and civic reports visible to the admin account.</p></div></div><div class="admin-timeline" id="admin-activity-list"><div class="admin-loading-surface">Loading recent records…</div></div><p class="admin-footnote">This is a recent-records view, not a complete audit trail. Login events and every administrative action require a dedicated server-side audit log.</p>';
  const [profilesResult, issuesResult] = await Promise.all([
    supabase.from("profiles").select("id,full_name,email,role,created_at").order("created_at", { ascending: false }).limit(12),
    supabase.from("issues").select("id,title,status,created_at").order("created_at", { ascending: false }).limit(12)
  ]);
  const rows = [];
  (profilesResult.data || []).forEach((p) => rows.push({ kind: "Account created", detail: (p.full_name || p.email || "New account") + " · " + (p.role || "user"), at: p.created_at, icon: "♙" }));
  (issuesResult.data || []).forEach((i) => rows.push({ kind: "Civic report submitted", detail: (i.title || "Untitled report") + " · " + (i.status || "open"), at: i.created_at, icon: "▤" }));
  rows.sort((a,b) => new Date(b.at || 0) - new Date(a.at || 0));
  const slot = container.querySelector("#admin-activity-list");
  if (profilesResult.error && issuesResult.error) {
    slot.innerHTML = '<div class="admin-empty-state">Activity records could not be loaded. Check admin read permissions.</div>';
    return;
  }
  slot.innerHTML = rows.length ? rows.slice(0,20).map((r) => '<article class="admin-timeline-item"><span class="admin-timeline-icon">' + r.icon + '</span><div class="admin-timeline-copy"><strong>' + safe(r.kind) + '</strong><p>' + safe(r.detail) + '</p></div><time>' + safe(formatDate(r.at)) + '</time></article>').join("") : '<div class="admin-empty-state">No recent records were found.</div>';
}

async function renderNotifications(container, supabase) {
  container.innerHTML = '<div class="admin-section-intro"><div><span class="admin-eyebrow">MESSAGING</span><h2>Notifications</h2><p>Review notifications delivered to your admin account.</p></div></div><div class="admin-notice-card"><span class="admin-notice-symbol">✉</span><div><strong>Platform announcements</strong><p>Broadcasting to citizens, staff, or departments needs a protected admin endpoint. This view currently shows your own notification inbox only.</p></div></div><div class="admin-notification-list" id="admin-notification-list"><div class="admin-loading-surface">Loading notifications…</div></div>';
  const { data, error } = await supabase.from("notifications").select("id,type,title,message,created_at,read_at").order("created_at", { ascending: false }).limit(30);
  const slot = container.querySelector("#admin-notification-list");
  if (error) {
    slot.innerHTML = '<div class="admin-empty-state">Notifications could not be loaded.</div>';
    return;
  }
  slot.innerHTML = data?.length ? data.map((n) => '<article class="admin-notification-row ' + (n.read_at ? "" : "is-unread") + '"><span class="admin-notification-dot"></span><div><strong>' + safe(n.title) + '</strong><p>' + safe(n.message) + '</p><time>' + safe(formatDate(n.created_at)) + '</time></div></article>').join("") : '<div class="admin-empty-state">Your admin inbox is clear.</div>';
}
