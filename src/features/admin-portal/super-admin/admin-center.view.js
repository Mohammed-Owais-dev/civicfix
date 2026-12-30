import { getSupabaseClient } from "../../../services/supabase.client.js";
import { escapeHtml } from "../../../utils/validators.js";
import { showToast } from "../../../components/toast/toast.js";

const formatDate = (value) => value ? new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "—";
const safe = (value) => escapeHtml(value == null || value === "" ? "—" : String(value));
const departmentSkeleton = () => '<div class="admin-data-grid admin-skeleton-grid" aria-hidden="true">' + Array.from({ length: 6 }, () => '<article class="admin-info-card admin-skeleton-card"><span class="admin-skeleton-block admin-skeleton-mark"></span><span class="admin-skeleton-block admin-skeleton-line admin-skeleton-short"></span><span class="admin-skeleton-block admin-skeleton-line admin-skeleton-title"></span><span class="admin-skeleton-block admin-skeleton-line admin-skeleton-medium"></span><span class="admin-skeleton-block admin-skeleton-line admin-skeleton-wide"></span></article>').join("") + '</div>';
const timelineSkeleton = () => '<div class="admin-timeline admin-skeleton-list" aria-hidden="true">' + Array.from({ length: 5 }, () => '<div class="admin-skeleton-row"><span class="admin-skeleton-block admin-skeleton-avatar"></span><span class="admin-skeleton-copy"><span class="admin-skeleton-block admin-skeleton-line admin-skeleton-medium"></span><span class="admin-skeleton-block admin-skeleton-line admin-skeleton-wide"></span></span><span class="admin-skeleton-block admin-skeleton-line admin-skeleton-date"></span></div>').join("") + '</div>';
const inboxSkeleton = () => '<div class="admin-notification-list admin-skeleton-list" aria-hidden="true">' + Array.from({ length: 4 }, () => '<div class="admin-skeleton-row"><span class="admin-skeleton-block admin-skeleton-dot"></span><span class="admin-skeleton-copy"><span class="admin-skeleton-block admin-skeleton-line admin-skeleton-medium"></span><span class="admin-skeleton-block admin-skeleton-line admin-skeleton-wide"></span><span class="admin-skeleton-block admin-skeleton-line admin-skeleton-short"></span></span></div>').join("") + '</div>';

const messageCardsSkeleton = (count = 4) => '<div class="admin-skeleton-list admin-message-skeleton-list" role="status" aria-label="Loading messages">' + Array.from({ length: count }, () => '<article class="admin-message-skeleton-card"><span class="admin-skeleton-block admin-skeleton-avatar"></span><span class="admin-skeleton-copy"><span class="admin-skeleton-block admin-skeleton-line admin-skeleton-medium"></span><span class="admin-skeleton-block admin-skeleton-line admin-skeleton-wide"></span><span class="admin-skeleton-block admin-skeleton-line admin-skeleton-short"></span></span></article>').join("") + '</div>';
const recipientRowsSkeleton = () => '<div class="admin-recipient-skeleton-list" role="status" aria-label="Loading recipients">' + Array.from({ length: 6 }, () => '<div class="admin-recipient-skeleton-row"><span class="admin-skeleton-block admin-skeleton-avatar"></span><span class="admin-skeleton-copy"><span class="admin-skeleton-block admin-skeleton-line admin-skeleton-medium"></span><span class="admin-skeleton-block admin-skeleton-line admin-skeleton-short"></span></span><span class="admin-skeleton-block admin-skeleton-mark"></span></div>').join("") + '</div>';


export async function renderAdminCenterView(container, section) {
  const supabase = getSupabaseClient();
  if (section === "departments") return renderDepartments(container, supabase);
  if (section === "activity") return renderActivity(container, supabase);
  if (section === "notifications") return renderNotifications(container, supabase);
}

async function renderDepartments(container, supabase) {
  container.innerHTML = '<div class="admin-section-intro"><div><span class="admin-eyebrow">ORGANISATION</span><h2>Departments</h2><p>Department directory and team allocation.</p></div></div><div id="admin-departments-grid" class="admin-data-grid admin-departments-grid">' + departmentSkeleton() + '</div>';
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
    return '<article class="admin-info-card admin-department-card"><div class="admin-info-card-top"><span class="admin-dept-mark">▦</span><span class="admin-count-chip">' + members.length + ' members</span></div><h3>' + safe(d.name) + '</h3><p>' + safe(d.category_key || "General department") + '</p><div class="admin-card-metrics"><span><strong>' + heads + '</strong> Heads</span><span><strong>' + staff + '</strong> Staff</span></div></article>';
  }).join("") : '<div class="admin-empty-state">No departments are available yet.</div>';
}

async function renderActivity(container, supabase) {
  container.innerHTML = '<div class="admin-section-intro"><div><span class="admin-eyebrow">RECENT RECORDS</span><h2>Activity overview</h2><p>Recent account registrations and civic reports visible to the admin account.</p></div></div><div id="admin-activity-list">' + timelineSkeleton() + '</div><p class="admin-footnote">This is a recent-records view, not a complete audit trail. Login events and every administrative action require a dedicated server-side audit log.</p>';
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
  container.innerHTML = '<div class="admin-section-intro"><div><span class="admin-eyebrow">MESSAGING CENTRE</span><h2>Messaging centre</h2><p>Send a direct message or an announcement to a selected group.</p></div></div>' +
    '<div class="admin-message-tabs" role="tablist" aria-label="Messaging sections"><button type="button" class="admin-message-tab active" data-message-tab="compose">Compose</button><button type="button" class="admin-message-tab" data-message-tab="sent">Sent messages</button><button type="button" class="admin-message-tab" data-message-tab="inbox">Inbox</button></div>' +
    '<section id="admin-compose-panel">' +
    '<form class="admin-message-composer" id="admin-message-form">' +
    '<h3>Compose a message</h3><p>Choose a group, or select multiple individual users.</p>' +
    '<div class="admin-message-grid">' +
    '<div class="admin-message-field full"><label for="admin-message-audience">Send to</label><select id="admin-message-audience" required>' +
    '<option value="citizens">All citizens</option><option value="all_users">All users</option><option value="department_heads">All department heads</option><option value="staff">All staff</option><option value="admins">All admins</option><option value="user">Specific users</option></select></div>' +
    '<div class="admin-message-field full" id="admin-message-picker-wrap" hidden><label>Selected recipients</label><div class="admin-recipient-picker-summary"><span id="admin-recipient-summary">No users selected</span><button type="button" class="btn btn-secondary" id="admin-open-recipient-picker">Choose users</button></div><div class="admin-recipient-chips" id="admin-recipient-chips"></div></div>' +
    '<div class="admin-message-field full"><label for="admin-message-title">Subject</label><input id="admin-message-title" maxlength="100" required placeholder="Enter a clear subject" /></div>' +
    '<div class="admin-message-field full"><label for="admin-message-body">Message</label><textarea id="admin-message-body" maxlength="1500" required placeholder="Write your message or announcement…"></textarea></div></div>' +
    '<div class="admin-message-actions"><span class="admin-message-hint">Delivered to recipients as in-app notifications.</span><button class="btn btn-primary admin-message-send" id="admin-message-send" type="submit">Send message</button></div></form>' +
    '<div class="admin-notice-card"><span class="admin-notice-symbol">✉</span><div><strong>Admin messaging</strong><p>Group messages are delivered individually to each matching account.</p></div></div>' +
    '</section><section id="admin-sent-panel" hidden><div id="admin-sent-list">' + messageCardsSkeleton() + '</div></section>' +
    '<section id="admin-inbox-panel" hidden><h3 class="admin-notifications-heading">Admin inbox</h3><div id="admin-notification-list">' + inboxSkeleton() + '</div></section>' +
    '<div class="admin-recipient-modal" id="admin-recipient-modal" hidden><div class="admin-recipient-backdrop" data-recipient-close></div><section class="admin-recipient-dialog" role="dialog" aria-modal="true" aria-labelledby="admin-recipient-title">' +
    '<div class="admin-recipient-dialog-head"><div><span class="admin-eyebrow">RECIPIENTS</span><h3 id="admin-recipient-title">Choose users</h3><p>Search by name or email and select multiple people.</p></div><button type="button" class="admin-recipient-close" aria-label="Close" data-recipient-close>×</button></div>' +
    '<label class="admin-recipient-search"><span>⌕</span><input id="admin-recipient-search" type="search" placeholder="Search name or email…" autocomplete="off" /></label>' +
    '<div class="admin-recipient-toolbar"><span id="admin-recipient-result-count">Loading users…</span><button type="button" id="admin-select-filtered">Select visible</button></div>' +
    '<div class="admin-recipient-results" id="admin-recipient-results">' + recipientRowsSkeleton() + '</div>' +
    '<div class="admin-recipient-dialog-foot"><span id="admin-recipient-selected-count">0 selected</span><div><button type="button" class="btn btn-secondary" data-recipient-close>Cancel</button><button type="button" class="btn btn-primary" id="admin-confirm-recipients">Done</button></div></div></section></div>';

  const audience = container.querySelector("#admin-message-audience");
  const pickerWrap = container.querySelector("#admin-message-picker-wrap");
  const modal = container.querySelector("#admin-recipient-modal");
  // Keep the modal in the document body while open. This escapes dashboard
  // stacking/transform contexts so fixed positioning and backdrop-filter work
  // against the real viewport, not just the admin content container.
  const modalPlaceholder = document.createComment("recipient-modal-placeholder");
  modal.parentNode.insertBefore(modalPlaceholder, modal);
  const closeRecipientModal = () => {
    modal.hidden = true;
    document.body.classList.remove("admin-recipient-open");
    if (modalPlaceholder.parentNode) modalPlaceholder.parentNode.insertBefore(modal, modalPlaceholder);
    else modal.remove();
  };
  const search = container.querySelector("#admin-recipient-search");
  const results = container.querySelector("#admin-recipient-results");
  const selectedIds = new Set();
  let users = [];
  let inboxResult;
  const [usersResult, inbox] = await Promise.all([
    supabase.from("profiles").select("id,full_name,email,role").order("full_name"),
    supabase.from("notifications").select("id,type,title,message,created_at,read_at").order("created_at", { ascending: false }).limit(30),
    supabase.from("admin_messages").select("id,title,message,audience,created_at,updated_at").order("created_at", { ascending: false }).limit(100)
  ]);
  inboxResult = inbox;
  users = usersResult.data || [];
  if (usersResult.error) {
    console.error("CivicFix recipient lookup failed:", usersResult.error);
  }

  const sentMessagesResult = await supabase.from("admin_messages").select("id,title,message,audience,created_at,updated_at").order("created_at", { ascending: false }).limit(100);
  const selectedUsers = () => users.filter((u) => selectedIds.has(u.id));
  const messageTabs = container.querySelectorAll("[data-message-tab]");
  const panels = { compose: container.querySelector("#admin-compose-panel"), sent: container.querySelector("#admin-sent-panel"), inbox: container.querySelector("#admin-inbox-panel") };
  messageTabs.forEach((tab) => tab.addEventListener("click", () => {
    messageTabs.forEach((item) => item.classList.toggle("active", item === tab));
    Object.entries(panels).forEach(([key, panel]) => { panel.hidden = key !== tab.dataset.messageTab; });
  }));
  const renderSelected = () => {
    const chosen = selectedUsers();
    container.querySelector("#admin-recipient-summary").textContent = chosen.length ? chosen.length + " user(s) selected" : "No users selected";
    modal.querySelector("#admin-recipient-selected-count").textContent = chosen.length + " selected";
    container.querySelector("#admin-recipient-chips").innerHTML = chosen.map((u) =>
      '<span class="admin-recipient-chip">' + safe(u.full_name || u.email || "Unnamed user") + '<button type="button" data-remove-recipient="' + safe(u.id) + '" aria-label="Remove ' + safe(u.full_name || u.email || "user") + '">×</button></span>'
    ).join("");
  };
  const renderUsers = () => {
    if (usersResult.error) {
      modal.querySelector("#admin-recipient-result-count").textContent = "Unable to load users";
      results.innerHTML = '<div class="admin-empty-state">Users could not be loaded. Check the profiles read permission and try again.</div>';
      return;
    }
    const term = search.value.trim().toLowerCase();
    const filtered = users.filter((u) => [u.full_name, u.email, u.role].some((v) => String(v || "").toLowerCase().includes(term)));
    modal.querySelector("#admin-recipient-result-count").textContent = filtered.length + " user(s) found";
    results.innerHTML = filtered.length ? filtered.map((u) => {
      const name = u.full_name || "Unnamed user";
      const email = u.email || "No email available";
      return '<label class="admin-recipient-option"><input type="checkbox" data-recipient-id="' + safe(u.id) + '"' + (selectedIds.has(u.id) ? " checked" : "") + ' /><span class="admin-recipient-avatar">' + safe(name.trim().charAt(0).toUpperCase()) + '</span><span class="admin-recipient-user-copy"><strong>' + safe(name) + '</strong><small>' + safe(email) + '</small></span><span class="admin-recipient-role">' + safe(u.role || "user") + '</span></label>';
    }).join("") : '<div class="admin-empty-state">No matching users found.</div>';
  };
  audience.addEventListener("change", () => {
    const specific = audience.value === "user";
    pickerWrap.hidden = !specific;
    if (!specific) {
      selectedIds.clear();
      renderSelected();
    }
  });
  container.querySelector("#admin-open-recipient-picker").addEventListener("click", () => {
    if (modal.parentNode !== document.body) document.body.appendChild(modal);
    document.body.classList.add("admin-recipient-open");
    modal.hidden = false;
    search.value = "";
    renderUsers();
    requestAnimationFrame(() => search.focus());
  });
  modal.querySelectorAll("[data-recipient-close]").forEach((button) => button.addEventListener("click", closeRecipientModal));
  const handleRecipientEscape = (event) => {
    if (event.key === "Escape" && !modal.hidden) closeRecipientModal();
  };
  document.addEventListener("keydown", handleRecipientEscape);
  search.addEventListener("input", renderUsers);
  results.addEventListener("change", (event) => {
    const checkbox = event.target.closest("[data-recipient-id]");
    if (!checkbox) return;
    if (checkbox.checked) selectedIds.add(checkbox.dataset.recipientId);
    else selectedIds.delete(checkbox.dataset.recipientId);
    renderSelected();
    modal.querySelector("#admin-recipient-selected-count").textContent = selectedIds.size + " selected";
  });
  container.querySelector("#admin-select-filtered").addEventListener("click", () => {
    const term = search.value.trim().toLowerCase();
    users.filter((u) => [u.full_name, u.email, u.role].some((v) => String(v || "").toLowerCase().includes(term))).forEach((u) => selectedIds.add(u.id));
    renderUsers();
    renderSelected();
  });
  container.querySelector("#admin-confirm-recipients").addEventListener("click", () => {
    closeRecipientModal();
    renderSelected();
  });
  container.querySelector("#admin-recipient-chips").addEventListener("click", (event) => {
    const button = event.target.closest("[data-remove-recipient]");
    if (!button) return;
    selectedIds.delete(button.dataset.removeRecipient);
    renderSelected();
    renderUsers();
  });
  renderSelected();

  container.querySelector("#admin-message-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const title = container.querySelector("#admin-message-title").value.trim();
    const message = container.querySelector("#admin-message-body").value.trim();
    const targetUserIds = [...selectedIds];
    if (!title || !message || (audience.value === "user" && !targetUserIds.length)) {
      showToast(audience.value === "user" && !targetUserIds.length ? "Choose at least one recipient." : "Complete the subject and message.", "error");
      return;
    }
    const sendButton = container.querySelector("#admin-message-send");
    sendButton.disabled = true;
    sendButton.textContent = "Sending…";
    try {
      const { data, error } = await supabase.functions.invoke("admin-message", {
        body: { audience: audience.value, targetUserIds: audience.value === "user" ? targetUserIds : [], title, message }
      });
      if (error) {
        let detail = error.message || "Could not send the message.";
        try { const payload = await error.context?.json?.(); if (payload?.error) detail = payload.error; } catch {}
        throw new Error(detail);
      }
      showToast("Message sent to " + (data?.sentCount ?? "selected") + " account(s).", "success");
      const sentMessagesResult = await supabase.from("admin_messages").select("id,title,message,audience,created_at,updated_at").order("created_at", { ascending: false }).limit(100);
      renderSentMessages(sentMessagesResult);
      container.querySelector("#admin-message-title").value = "";
      container.querySelector("#admin-message-body").value = "";
      selectedIds.clear();
      renderSelected();
    } catch (err) {
      showToast(err.message || "Could not send the message.", "error");
    } finally {
      sendButton.disabled = false;
      sendButton.textContent = "Send message";
    }
  });
  function renderSentMessages(result) {
    const sentSlot = container.querySelector("#admin-sent-list");
    if (result.error) { sentSlot.innerHTML = '<div class="admin-empty-state">Sent messages could not be loaded.</div>'; return; }
    const messages = result.data || [];
    if (!messages.length) { sentSlot.innerHTML = '<div class="admin-empty-state">You have not sent any messages yet.</div>'; return; }
    sentSlot.innerHTML = messages.map((m) => '<article class="admin-sent-card" data-message-card="' + safe(m.id) + '"><div class="admin-sent-card-head"><div><span class="admin-eyebrow">' + safe(m.audience.replaceAll("_"," ")) + '</span><h3>' + safe(m.title) + '</h3><p>' + safe(formatDate(m.created_at)) + (m.updated_at !== m.created_at ? ' · Edited ' + safe(formatDate(m.updated_at)) : '') + '</p></div><button type="button" class="btn btn-secondary" data-readers="' + safe(m.id) + '">Who read it</button></div><p class="admin-sent-body">' + safe(m.message) + '</p><div class="admin-sent-stats" id="admin-message-stats-' + safe(m.id) + '">Loading delivery status…</div><form class="admin-inline-edit" data-edit-form="' + safe(m.id) + '" hidden><label>Subject<input name="title" maxlength="100" required value="' + safe(m.title) + '"></label><label>Message<textarea name="message" maxlength="1500" required>' + safe(m.message) + '</textarea></label><div><button type="button" class="btn btn-secondary" data-cancel-edit>Cancel</button><button type="submit" class="btn btn-primary">Save changes</button></div></form><div class="admin-readers-panel" id="admin-readers-' + safe(m.id) + '" hidden></div><div class="admin-sent-actions"><button type="button" class="btn btn-secondary" data-edit="' + safe(m.id) + '">Edit message</button></div></article>').join("");
    messages.forEach(async (m) => {
      const stats = await supabase.from("admin_message_recipients").select("user_id,read_at").eq("message_id",m.id);
      const el = sentSlot.querySelector("#admin-message-stats-" + CSS.escape(m.id));
      if (!el) return;
      if (stats.error) { el.textContent = "Read tracking unavailable."; return; }
      const rows = stats.data || [], read = rows.filter((x) => x.read_at).length;
      el.textContent = rows.length + " recipients · " + read + " read · " + (rows.length-read) + " unread";
    });
  }
  renderSentMessages(sentMessagesResult);
  const sentSlot = container.querySelector("#admin-sent-list");
  sentSlot.addEventListener("click", async (event) => {
    const edit = event.target.closest("[data-edit]");
    const cancel = event.target.closest("[data-cancel-edit]");
    const readersButton = event.target.closest("[data-readers]");
    if (edit) { const form = sentSlot.querySelector('[data-edit-form="' + CSS.escape(edit.dataset.edit) + '"]'); form.hidden = !form.hidden; return; }
    if (cancel) { cancel.closest("form").hidden = true; return; }
    if (readersButton) {
      const id = readersButton.dataset.readers, panel = sentSlot.querySelector("#admin-readers-" + CSS.escape(id));
      if (!panel.hidden) { panel.hidden = true; return; }
      panel.hidden = false; panel.innerHTML = '<div class="admin-loading-surface">Loading recipients…</div>';
      const { data, error } = await supabase.from("admin_message_recipients").select("user_id,read_at").eq("message_id",id).not("read_at","is",null).order("read_at",{ascending:false});
      if (error) { panel.innerHTML = '<p class="admin-no-readers">Reader details could not be loaded.</p>'; return; }
      const readers = data || [];
      const ids = readers.map((row) => row.user_id);
      const people = ids.length ? await supabase.from("profiles").select("id,full_name,email").in("id",ids) : {data:[]};
      const byId = new Map((people.data || []).map((p) => [p.id,p]));
      panel.innerHTML = '<div class="admin-readers-heading"><strong>People who read this message</strong><span>' + readers.length + ' reader(s)</span></div>' + (readers.length ? readers.map((row) => { const person=byId.get(row.user_id)||{}; return '<div class="admin-reader-row"><span class="admin-reader-person"><strong>' + safe(person.full_name || "CivicFix user") + '</strong><small>' + safe(person.email || "") + '</small></span><time>' + safe(formatDate(row.read_at)) + '</time></div>'; }).join("") : '<div class="admin-no-readers"><strong>No reads yet</strong><p>Readers will appear here after they open this message.</p></div>');
    }
  });
  sentSlot.addEventListener("submit", async (event) => {
    const form = event.target.closest("[data-edit-form]");
    if (!form) return;
    event.preventDefault();
    const submit = form.querySelector('[type="submit"]'); submit.disabled = true; submit.textContent = "Saving…";
    try {
      const { data, error } = await supabase.functions.invoke("admin-message", { body: { action:"edit", messageId:form.dataset.editForm, title:form.elements.title.value.trim(), message:form.elements.message.value.trim() } });
      if (error) { let detail=error.message; try { const payload=await error.context?.json?.(); if(payload?.error) detail=payload.error; } catch {} throw new Error(detail); }
      showToast("Message updated for all recipients.", "success");
      const refreshed=await supabase.from("admin_messages").select("id,title,message,audience,created_at,updated_at").order("created_at",{ascending:false}).limit(100);
      renderSentMessages(refreshed);
    } catch (err) { showToast(err.message || "Could not update message.", "error"); }
    finally { submit.disabled=false; submit.textContent="Save changes"; }
  });
  const slot = container.querySelector("#admin-notification-list");
  if (inboxResult.error) {
    slot.innerHTML = '<div class="admin-empty-state">Notifications could not be loaded.</div>';
    return;
  }
  const data = inboxResult.data || [];
  slot.innerHTML = data.length ? '<div class="admin-inbox-summary"><div><span class="admin-eyebrow">YOUR MESSAGES</span><h3>Inbox</h3><p>Announcements and updates sent to your admin account.</p></div><span class="admin-inbox-count">' + data.length + ' message(s)</span></div><div class="admin-inbox-list">' + data.map((n) => '<article class="admin-inbox-card ' + (n.read_at ? "is-read" : "is-unread") + '"><span class="admin-inbox-icon" aria-hidden="true">' + (n.read_at ? "✉" : "●") + '</span><div class="admin-inbox-copy"><div class="admin-inbox-card-top"><strong>' + safe(n.title) + '</strong><span class="admin-inbox-state">' + (n.read_at ? "Read" : "Unread") + '</span></div><p>' + safe(n.message) + '</p><time>' + safe(formatDate(n.created_at)) + '</time></div></article>').join("") + '</div>' : '<div class="admin-empty-state">Your admin inbox is clear.</div>';
}
