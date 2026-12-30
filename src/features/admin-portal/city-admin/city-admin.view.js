import { getState } from "../../../app/store.js";
import { getSupabaseClient } from "../../../services/supabase.client.js";
import { showToast } from "../../../components/toast/toast.js";
import { openModal, closeModal } from "../../../components/modal/modal.js";
import { escapeHtml } from "../../../utils/validators.js";
import { openIssueDetail } from "../../issues/issues.view.js";

const safe = (value) => escapeHtml(value == null || value === "" ? "—" : String(value));
const dateLabel = (value) => value ? new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "—";
const statusLabel = (value) => String(value || "open").replaceAll("_", " ");
const statuses = ["open", "verified", "in_progress", "resolved", "rejected"];

export async function renderCityAdminView(container) {
  const { user } = getState();
  const supabase = getSupabaseClient();
  const cityId = user?.city_id;
  const loadingMarkup = () => '<div class="city-admin-skeleton" role="status" aria-label="Loading city dashboard"><div class="city-admin-skeleton-heading"><i></i><b></b><span></span></div><div class="city-admin-skeleton-metrics">'+[1,2,3,4].map(()=>'<div class="city-admin-skeleton-card"><i></i><b></b><span></span></div>').join("")+'</div><div class="city-admin-skeleton-columns"><div class="city-admin-skeleton-panel"><b></b>'+[1,2,3,4].map(()=>'<span></span>').join("")+'</div><div class="city-admin-skeleton-panel"><b></b>'+[1,2,3,4].map(()=>'<span></span>').join("")+'</div></div></div>';
  container.innerHTML = '<section class="admin-workspace animate-fade-up"><header class="admin-workspace-head"><div class="admin-heading-copy"><span class="admin-eyebrow">CITY OPERATIONS</span><h1>City Administration</h1><p id="city-admin-subtitle">Preparing your city workspace…</p></div><div class="admin-live-pill"><span></span> City workspace</div></header><nav class="admin-nav-shell" aria-label="City administration sections"><div class="admin-nav-scroll">' +
    [["overview","Overview"],["complaints","Complaints"],["departments","Departments"],["residents","Citizens"],["analytics","Analytics"],["messages","Messaging"],].map(([id,label],i)=>'<button type="button" aria-current="'+(i===0?"page":"false")+'" class="admin-nav-item '+(i===0?"active":"")+'" data-city-tab="'+id+'">'+label+'</button>').join("") +
    '</div></nav><main class="admin-content-stage city-admin-stage" id="city-admin-content">'+loadingMarkup()+'</main></section>';
  const slot = container.querySelector("#city-admin-content");
  if (!cityId) {
    container.querySelector("#city-admin-subtitle").textContent = "City assignment required";
    slot.innerHTML = '<div class="city-admin-empty"><h2>Your account is not assigned to a city</h2><p>Ask the Super Admin to assign your city before using city operations.</p></div>';
    return;
  }

  let city, departments = [], people = [], issues = [];
  let unassignedDepartments = 0, unassignedIssues = 0;
  let activeTab = "overview";
  let messageRows = [];
  const loadData = async () => {
    slot.innerHTML = loadingMarkup();
    const results = await Promise.all([
      supabase.from("cities").select("id,name,state,is_active").eq("id",cityId).maybeSingle(),
      supabase.from("departments").select("id,name,category_key,created_at").eq("city_id",cityId).order("name"),
      supabase.from("profiles").select("id,full_name,email,role,department_id,created_at").eq("city_id",cityId).order("full_name"),
      supabase.from("issues").select("id,title,description,category,status,created_at,department_id,assigned_staff_id,reporter_id,latitude,longitude,resolution_note,before_photo_url,additional_photo_url,after_photo_url,upvotes_count").eq("city_id",cityId).order("created_at",{ascending:false}).limit(500),
      supabase.from("departments").select("id",{count:"exact",head:true}).is("city_id",null),
      supabase.from("issues").select("id",{count:"exact",head:true}).is("city_id",null)
    ]);
    if (results[0].error || !results[0].data) throw results[0].error || new Error("City information unavailable.");
    if (results[1].error) throw results[1].error;
    if (results[2].error) throw results[2].error;
    if (results[3].error) throw results[3].error;
    city = results[0].data;
    departments = results[1].data || [];
    people = results[2].data || [];
    issues = results[3].data || [];
    unassignedDepartments = results[4].count || 0;
    unassignedIssues = results[5].count || 0;
    container.querySelector("#city-admin-subtitle").textContent = [city.name,city.state].filter(Boolean).join(", ");
    renderers[activeTab]();
  };
  const deptName = (id) => departments.find((d)=>d.id===id)?.name || "Unassigned";
  const personName = (id) => people.find((p)=>p.id===id)?.full_name || "Unassigned";
  const countStatus = (s) => issues.filter((i)=>i.status===s).length;
  const panelTitle = (eyebrow,title,description,action="") => '<div class="city-admin-section-heading"><div><span class="admin-eyebrow">'+safe(eyebrow)+'</span><h2>'+safe(title)+'</h2><p>'+safe(description)+'</p></div>'+action+'</div>';
  const metric = (value,label,icon,kind="") => '<article class="city-admin-metric '+kind+'"><span class="city-admin-metric-icon">'+icon+'</span><div><strong>'+value+'</strong><span>'+label+'</span></div></article>';
  const renderers = {
    overview() {
      const resolved=countStatus("resolved"), open=countStatus("open")+countStatus("verified"), progress=countStatus("in_progress");
      const setupNotice = unassignedDepartments || unassignedIssues
        ? '<div class="city-admin-setup-notice"><strong>Some existing records are not assigned to a city</strong><p>'+unassignedDepartments+' department(s) and '+unassignedIssues+' complaint(s) currently have no city assignment. Ask the Super Admin to map them to the correct city before managing those records here.</p></div>'
        : '';
      slot.innerHTML = panelTitle("CITY SNAPSHOT","Welcome, "+(user.full_name||"City Admin"),"Operational overview for "+city.name+".")+setupNotice+
        '<div class="city-admin-metrics">'+metric(issues.length,"Total complaints","▤")+metric(open,"Awaiting action","◷","is-warning")+metric(progress,"In progress","↗","is-info")+metric(resolved,"Resolved","✓","is-success")+'</div>'+
        '<div class="city-admin-overview-grid"><section class="city-admin-panel"><div class="city-admin-panel-head"><div><h3>Department overview</h3><p>Teams and workload</p></div><button class="city-admin-text-button" data-open-tab="departments">Manage</button></div>'+
        (departments.length?departments.map(d=>{const rows=issues.filter(i=>i.department_id===d.id);const members=people.filter(p=>p.department_id===d.id);return '<div class="city-admin-dept-row"><span class="city-admin-dept-symbol">▦</span><div class="city-admin-dept-copy"><strong>'+safe(d.name)+'</strong><small>'+members.length+' team members · '+rows.length+' complaints</small></div><span class="city-admin-dept-total">'+rows.filter(i=>i.status!=="resolved").length+' open</span></div>';}).join(""):'<p class="city-admin-empty-note">No departments yet.</p>')+
        '</section><section class="city-admin-panel"><div class="city-admin-panel-head"><div><h3>Recent complaints</h3><p>Latest reports from your city</p></div><button class="city-admin-text-button" data-open-tab="complaints">View all</button></div>'+
        (issues.length?issues.slice(0,6).map(i=>'<div class="city-admin-issue-row"><div class="city-admin-issue-copy"><strong>'+safe(i.title)+'</strong><small>'+safe(deptName(i.department_id))+' · '+safe(dateLabel(i.created_at))+'</small></div><span class="city-admin-status status-'+safe(i.status)+'">'+safe(statusLabel(i.status))+'</span></div>').join(""):'<p class="city-admin-empty-note">No complaints recorded.</p>')+
        '</section></div>';
    },
    complaints() {
      slot.innerHTML = panelTitle("CITY SERVICE REQUESTS","Complaints","Review new reports and manage verified or rejected complaints in "+city.name+".")+
        '<div class="city-admin-message-tabs city-admin-complaint-tabs" role="group" aria-label="Complaint status filter"><button type="button" class="active" aria-pressed="true" data-complaint-tab="new"><span>New</span><span class="city-admin-tab-count">'+issues.filter(i=>i.status==="open").length+'</span></button><button type="button" aria-pressed="false" data-complaint-tab="done"><span>Done</span><span class="city-admin-tab-count">'+issues.filter(i=>i.status==="verified"||i.status==="rejected").length+'</span></button></div>'+
        '<section class="city-admin-panel"><div class="city-admin-filter-row"><input class="glass-input" id="city-issue-search" type="search" placeholder="Search complaints…"><select class="glass-input" id="city-issue-dept"><option value="all">All departments</option>'+departments.map(d=>'<option value="'+safe(d.id)+'">'+safe(d.name)+'</option>').join("")+'</select></div><div class="city-admin-table-wrap"><table class="city-admin-table"><thead><tr><th>Complaint</th><th>Department</th><th>Assigned staff</th><th>Status</th><th>Reported</th><th></th></tr></thead><tbody id="city-issue-rows"></tbody></table></div></section>';
      let complaintTab="new";
      const body=slot.querySelector("#city-issue-rows");
      const tabs=slot.querySelectorAll("[data-complaint-tab]");
      const draw=()=>{
        const q=slot.querySelector("#city-issue-search").value.trim().toLowerCase(),dep=slot.querySelector("#city-issue-dept").value;
        const rows=issues.filter(i=>(complaintTab==="new"?i.status==="open":i.status==="verified"||i.status==="rejected")&&(!q||(i.title+" "+i.description).toLowerCase().includes(q))&&(dep==="all"||i.department_id===dep));
        body.innerHTML=rows.length?rows.map(i=>'<tr class="city-admin-complaint-row" data-open-complaint="'+safe(i.id)+'" tabindex="0" role="button" aria-label="Open complaint: '+safe(i.title)+'"><td><strong>'+safe(i.title)+'</strong><small class="city-admin-cell-sub">'+safe(i.category)+'</small></td><td>'+safe(deptName(i.department_id))+'</td><td>'+safe(personName(i.assigned_staff_id))+'</td><td><span class="city-admin-status status-'+safe(i.status)+'">'+safe(statusLabel(i.status))+'</span></td><td>'+safe(dateLabel(i.created_at))+'</td><td><button type="button" class="city-admin-text-button" data-manage-issue="'+safe(i.id)+'">'+(complaintTab==="done"?"Edit status":"Review")+'</button></td></tr>').join(""):'<tr><td colspan="6">'+(complaintTab==="new"?"No new open complaints.":"No verified or rejected complaints yet.")+'</td></tr>';
      };
      tabs.forEach(t=>t.addEventListener("click",()=>{complaintTab=t.dataset.complaintTab;tabs.forEach(x=>{const active=x===t;x.classList.toggle("active",active);x.setAttribute("aria-pressed",String(active));});draw();}));
      ["#city-issue-search","#city-issue-dept"].forEach(sel=>slot.querySelector(sel).addEventListener(sel==="#city-issue-search"?"input":"change",draw));
      body.addEventListener("click",e=>{const manage=e.target.closest("[data-manage-issue]");if(manage){e.stopPropagation();manageIssue(issues.find(i=>i.id===manage.dataset.manageIssue));return;}const row=e.target.closest("[data-open-complaint]");if(row)openIssueDetail(issues.find(i=>i.id===row.dataset.openComplaint),loadData);});
      body.addEventListener("keydown",e=>{if(e.key!=="Enter"&&e.key!==" ")return;const row=e.target.closest("[data-open-complaint]");if(row){e.preventDefault();openIssueDetail(issues.find(i=>i.id===row.dataset.openComplaint),loadData);}});
      draw();
    },
    departments() {
      const totalComplaints=issues.filter(i=>departments.some(d=>d.id===i.department_id)).length;
      const activeComplaints=issues.filter(i=>i.department_id&&!["resolved","rejected"].includes(i.status)).length;
      const assignedHeads=departments.filter(d=>people.some(p=>p.department_id===d.id&&p.role==="department_head")).length;
      slot.innerHTML = panelTitle("CITY ORGANISATION","Departments","A clear overview of each team, its leadership and complaint workload.",'<button type="button" class="btn btn-primary" id="city-add-dept">Add department</button>')+
        '<div class="city-admin-department-overview"><div><span>Departments</span><strong>'+departments.length+'</strong></div><div><span>Assigned heads</span><strong>'+assignedHeads+'</strong></div><div><span>Active complaints</span><strong>'+activeComplaints+'</strong></div><div><span>Total routed</span><strong>'+totalComplaints+'</strong></div></div>'+
        '<section class="city-admin-department-directory"><div class="city-admin-department-directory-head"><div><h2>Department directory</h2><p>Select a team to view its complaints and members.</p></div><span>'+departments.length+' teams</span></div>'+
        '<div class="city-admin-department-list">'+(departments.length?departments.map(d=>{const members=people.filter(p=>p.department_id===d.id);const head=members.find(p=>p.role==="department_head");const rows=issues.filter(i=>i.department_id===d.id);const active=rows.filter(i=>!["resolved","rejected"].includes(i.status)).length;return '<button type="button" class="city-admin-department-row" data-city-department="'+safe(d.id)+'"><span class="city-admin-department-row-icon" aria-hidden="true">▦</span><span class="city-admin-department-row-main"><strong>'+safe(d.name)+'</strong><small>'+safe(d.category_key||"General")+'</small></span><span class="city-admin-department-row-head"><small>DEPARTMENT HEAD</small><strong>'+safe(head?.full_name||"Not assigned")+'</strong></span><span class="city-admin-department-row-work"><strong>'+rows.length+'</strong><small>Total complaints</small></span><span class="city-admin-department-row-active"><i></i>'+active+' active</span><span class="city-admin-department-row-arrow" aria-hidden="true">↗</span></button>';}).join(""):'<div class="city-admin-empty">No departments found for this city.</div>')+'</div></section>';
      slot.querySelector("#city-add-dept").addEventListener("click",()=>departmentModal());
      slot.querySelectorAll("[data-city-department]").forEach(button=>button.addEventListener("click",()=>openDepartment(button.dataset.cityDepartment)));
    },
    residents() {
      const residents=people.filter(p=>p.role==="citizen");
      const initials=name=>String(name||"C").trim().split(/\\s+/).slice(0,2).map(part=>part[0]||"").join("").toUpperCase();
      slot.innerHTML=panelTitle("CITY DIRECTORY","Citizens","Manage existing citizen accounts assigned to "+city.name+".",'<button type="button" class="btn btn-primary" id="city-assign-resident">＋ Assign citizen</button>')+
        '<div class="city-admin-citizen-stats"><article><span class="city-admin-citizen-stat-icon">♙</span><div><strong>'+residents.length+'</strong><small>Assigned citizens</small></div></article><article><span class="city-admin-citizen-stat-icon">✉</span><div><strong>'+residents.filter(p=>p.email).length+'</strong><small>With email address</small></div></article><article><span class="city-admin-citizen-stat-icon">＋</span><div><strong>Existing accounts</strong><small>Assignment only · no new account created</small></div></article></div>'+
        '<section class="city-admin-citizen-directory"><header class="city-admin-citizen-directory-head"><div><h3>Citizen directory</h3><p>Search and review citizen accounts assigned to your city.</p></div><label class="city-admin-citizen-search"><span aria-hidden="true">⌕</span><input id="city-citizen-search" type="search" placeholder="Search name or email…" autocomplete="off" aria-label="Search citizens"></label></header>'+
        '<div class="city-admin-citizen-table-wrap"><table class="city-admin-citizen-table"><thead><tr><th>Citizen</th><th>Email address</th><th>Joined CivicFix</th><th>Account</th></tr></thead><tbody id="city-citizen-rows">'+(residents.length?residents.map(p=>'<tr data-citizen-search="'+safe((p.full_name||"")+" "+(p.email||"")).toLowerCase()+'"><td><div class="city-admin-citizen-person"><span class="city-admin-citizen-avatar">'+safe(initials(p.full_name))+'</span><strong>'+safe(p.full_name||"Unnamed citizen")+'</strong></div></td><td>'+safe(p.email||"No email")+'</td><td>'+safe(dateLabel(p.created_at))+'</td><td><span class="city-admin-citizen-status"><i></i>Assigned</span></td></tr>').join(""):'<tr><td colspan="4"><div class="city-admin-citizen-empty"><span>♙</span><strong>No citizens assigned yet</strong><p>Assign an existing CivicFix citizen account to '+safe(city.name)+' to see it listed here.</p><button type="button" class="btn btn-secondary" data-empty-assign>Assign a citizen</button></div></td></tr>')+'</tbody></table></div><footer class="city-admin-citizen-directory-foot"><span id="city-citizen-count">'+residents.length+' '+(residents.length===1?"citizen":"citizens")+'</span><span>City: '+safe(city.name)+'</span></footer></section>';
      const assign=()=>openModal({title:"Assign an existing citizen",contentHtml:'<form id="city-resident-form" class="city-admin-modal-form"><p class="city-admin-panel-subtitle">Enter the email address used by the existing CivicFix account. This does not create a new account.</p><label>Citizen email<input class="glass-input" type="email" name="email" required placeholder="citizen@example.com"></label><button class="btn btn-primary" type="submit">Assign citizen to this city</button></form>',onMount(root){root.querySelector("form").addEventListener("submit",async e=>{e.preventDefault();const button=e.currentTarget.querySelector("button");button.disabled=true;try{const {data,error}=await supabase.functions.invoke("invite-user",{body:{action:"assign_citizen",email:e.currentTarget.elements.email.value.trim()}});if(error){let msg=error.message;try{const payload=await error.context?.clone?.().json?.();if(payload?.error)msg=payload.error;}catch{}throw new Error(msg);}showToast("Citizen assigned to this city.","success");closeModal();await loadData();}catch(err){showToast(err.message||"Could not assign citizen.","error");}finally{button.disabled=false;}});}});
      slot.querySelector("#city-assign-resident").addEventListener("click",assign);
      slot.querySelector("[data-empty-assign]")?.addEventListener("click",assign);
      const search=slot.querySelector("#city-citizen-search");
      search.addEventListener("input",()=>{const query=search.value.trim().toLowerCase();let visible=0;slot.querySelectorAll("#city-citizen-rows tr[data-citizen-search]").forEach(row=>{const match=row.dataset.citizenSearch.includes(query);row.hidden=!match;if(match)visible++;});const count=slot.querySelector("#city-citizen-count");count.textContent=visible+" "+(visible===1?"citizen":"citizens");let empty=slot.querySelector(".city-admin-citizen-no-results");if(!visible&&!empty){empty=document.createElement("tr");empty.className="city-admin-citizen-no-results";empty.innerHTML='<td colspan="4"><div class="city-admin-citizen-empty"><strong>No matching citizens</strong><p>Try another name or email address.</p></div></td>';slot.querySelector("#city-citizen-rows").append(empty);}if(visible&&empty)empty.remove();});
    },
    analytics() {
      const total=issues.length||1, rows=statuses.map(s=>({label:statusLabel(s),value:countStatus(s)}));
      slot.innerHTML=panelTitle("PERFORMANCE","City analytics","Complaint trends and department workload for "+city.name+".")+
        '<div class="city-admin-analytics-grid"><section class="city-admin-panel"><h3>Complaint status distribution</h3><p class="city-admin-panel-subtitle">Current city-wide status breakdown</p>'+rows.map(r=>'<div class="city-admin-bar-row"><div><strong>'+safe(r.label)+'</strong><span>'+r.value+' · '+Math.round(r.value/total*100)+'%</span></div><div class="city-admin-bar-track"><i style="width:'+Math.round(r.value/total*100)+'%"></i></div></div>').join("")+'</section><section class="city-admin-panel"><h3>Department workload</h3><p class="city-admin-panel-subtitle">Reports and unresolved items by department</p>'+(departments.length?departments.map(d=>{const all=issues.filter(i=>i.department_id===d.id),pending=all.filter(i=>i.status!=="resolved"&&i.status!=="rejected").length;return '<div class="city-admin-bar-row"><div><strong>'+safe(d.name)+'</strong><span>'+pending+' unresolved / '+all.length+'</span></div><div class="city-admin-bar-track"><i style="width:'+Math.round(pending/Math.max(1,all.length)*100)+'%"></i></div></div>';}).join(""):'<p class="city-admin-empty-note">No department data yet.</p>')+'</section></div>';
    },
    messages() { renderMessages(); },
  };

  function openDepartment(departmentId) {
    const department=departments.find(d=>d.id===departmentId);
    if(!department)return;
    const rows=issues.filter(i=>i.department_id===departmentId);
    const members=people.filter(p=>p.department_id===departmentId);
    const head=members.find(p=>p.role==="department_head");
    const staff=members.filter(p=>p.role==="staff");
    const active=rows.filter(i=>!["resolved","rejected"].includes(i.status)).length;
    const complaintRows=rows.length?rows.map(i=>'<article class="city-admin-dept-complaint"><div class="city-admin-dept-complaint-main"><strong>'+safe(i.title)+'</strong><span>'+safe(i.category)+' · '+safe(dateLabel(i.created_at))+'</span></div><span class="city-admin-status status-'+safe(i.status)+'">'+safe(statusLabel(i.status))+'</span><p>'+safe(i.description)+'</p><small>Assigned staff: '+safe(personName(i.assigned_staff_id))+'</small></article>').join(""):'<div class="city-admin-dept-empty"><span>▤</span><strong>No complaints assigned yet</strong><p>Complaints verified and routed to this department will appear here.</p></div>';
    openModal({title:department.name,contentHtml:'<div class="city-admin-dept-window"><div class="city-admin-dept-window-summary"><div><span>DEPARTMENT OVERVIEW</span><strong>'+rows.length+'</strong><small>Total complaints</small></div><div><span>ACTIVE WORK</span><strong>'+active+'</strong><small>Awaiting completion</small></div><div><span>TEAM MEMBERS</span><strong>'+members.length+'</strong><small>'+staff.length+' staff</small></div></div><section class="city-admin-dept-window-team"><div><span>Department Head</span><strong>'+safe(head?.full_name||"Not assigned")+'</strong></div><div><span>Assigned staff</span><strong>'+safe(staff.map(p=>p.full_name).filter(Boolean).join(", ")||"No staff assigned")+'</strong></div></section><div class="city-admin-dept-window-heading"><div><h3>Assigned complaints</h3><p>Reports routed to this department by the City Admin.</p></div><span>'+rows.length+' total</span></div><div class="city-admin-dept-complaint-list">'+complaintRows+'</div></div>'});
  }

  async function departmentModal() {
    openModal({title:"Add department",contentHtml:'<form id="city-dept-form" class="city-admin-modal-form"><label>Department name<input class="glass-input" name="name" maxlength="100" required placeholder="e.g. Roads & Infrastructure"></label><label>Category key<input class="glass-input" name="category_key" maxlength="80" required placeholder="e.g. roads"></label><button class="btn btn-primary" type="submit">Create department</button></form>',onMount(root){root.querySelector("form").addEventListener("submit",async e=>{e.preventDefault();const f=e.currentTarget;const values={name:f.elements.name.value.trim(),category_key:f.elements.category_key.value.trim(),city_id:cityId};try{const result=await supabase.from("departments").insert(values);if(result.error)throw result.error;showToast("Department created.","success");closeModal();await loadData();}catch(err){showToast(err.message||"Could not create department.","error");}});}});
  }
  async function manageIssue(issue) {
    if(!issue)return;
    const cityStatuses=["open","verified","rejected"];
    const isDone=issue.status==="verified"||issue.status==="rejected";
    openModal({title:isDone?"Edit complaint status":"Verify and route complaint",contentHtml:'<form id="city-issue-form" class="city-admin-modal-form"><div class="city-admin-issue-detail"><strong>'+safe(issue.title)+'</strong><p>'+safe(issue.description)+'</p><small>'+(isDone?"Change the decision or reopen this complaint for another review.":"Confirm the report, then route it to the responsible department. The Department Head will handle staff assignment.")+'</small></div>'+(isDone?'':'<label>Department<select class="glass-input" name="departmentId"><option value="">Not assigned yet</option>'+departments.map(d=>'<option value="'+safe(d.id)+'" '+(issue.department_id===d.id?"selected":"")+'>'+safe(d.name)+'</option>').join("")+'</select></label>')+'<label>Complaint status<select class="glass-input" name="status">'+cityStatuses.map(s=>'<option value="'+s+'" '+(issue.status===s?"selected":"")+'>'+safe(statusLabel(s))+'</option>').join("")+'</select></label><button class="btn btn-primary" type="submit">'+(isDone?"Update status":"Save verification and routing")+'</button></form>',onMount(root){const form=root.querySelector("form");form.addEventListener("submit",async e=>{e.preventDefault();const f=e.currentTarget;try{const dep=isDone?issue.department_id:(f.elements.departmentId.value||null);if(!isDone&&f.elements.status.value==="verified"&&!dep){showToast("Choose a department before verifying this complaint.","error");return;}const update={status:f.elements.status.value,updated_at:new Date().toISOString()};if(!isDone){update.department_id=dep;update.assigned_staff_id=null;}const {error}=await supabase.from("issues").update(update).eq("id",issue.id).eq("city_id",cityId);if(error)throw error;showToast(isDone?"Complaint status updated.":"Complaint verification and routing updated.","success");closeModal();await loadData();}catch(err){showToast(err.message||"Could not update complaint.","error");}});}});
  }
  async function renderMessages() {
    slot.innerHTML=panelTitle("CITY COMMUNICATIONS","Messaging centre","Send announcements to your city and track message reads.")+
      '<div class="city-admin-message-tabs"><button type="button" class="active" data-msg-tab="compose">Compose</button><button type="button" data-msg-tab="sent">Sent messages</button><button type="button" data-msg-tab="inbox">Inbox</button></div>'+
      '<section id="city-msg-compose" class="city-admin-panel"><form id="city-msg-form" class="city-admin-modal-form"><label>Send to<select class="glass-input" name="audience"><option value="admins">Super Admins</option><option value="city_admins">Other City Admins</option><option value="citizens">Citizens in my city</option><option value="user">Specific recipients</option></select></label><div id="city-msg-specific" hidden><label>Recipients<select class="glass-input" name="targetUserIds" multiple size="6"><option disabled>Loading eligible recipients…</option></select><small class="city-admin-panel-subtitle">Only Super Admins, other City Admins and citizens in your city are available.</small></label></div><label>Subject<input class="glass-input" name="title" maxlength="100" required></label><label>Message<textarea class="glass-input" name="message" maxlength="1500" rows="5" required></textarea></label><button class="btn btn-primary" type="submit">Send city message</button></form></section><section id="city-msg-sent" class="city-admin-panel" hidden><div id="city-msg-sent-list" class="admin-loading-surface">Loading sent messages…</div></section><section id="city-msg-inbox" class="city-admin-panel" hidden><div id="city-msg-inbox-list" class="admin-loading-surface">Loading inbox…</div></section>';
    const tabs=slot.querySelectorAll("[data-msg-tab]"), panels={compose:slot.querySelector("#city-msg-compose"),sent:slot.querySelector("#city-msg-sent"),inbox:slot.querySelector("#city-msg-inbox")};
    tabs.forEach(t=>t.addEventListener("click",()=>{tabs.forEach(x=>x.classList.toggle("active",x===t));Object.entries(panels).forEach(([k,p])=>p.hidden=k!==t.dataset.msgTab);}));
    const form=slot.querySelector("#city-msg-form"), audience=form.elements.audience, specific=slot.querySelector("#city-msg-specific");
    let eligibleRecipients=[];
    const recipientSelect=form.elements.targetUserIds;
    const recipientResult=await supabase.functions.invoke("admin-message",{body:{action:"list_recipients"}});
    if(!recipientResult.error&&Array.isArray(recipientResult.data?.recipients)){
      eligibleRecipients=recipientResult.data.recipients;
      recipientSelect.innerHTML=eligibleRecipients.map(p=>'<option value="'+safe(p.id)+'">'+safe(p.full_name||"Unnamed user")+' · '+safe(p.email)+' · '+safe(p.role.replaceAll("_"," ")) +'</option>').join("");
    }else{recipientSelect.innerHTML='<option disabled>Recipients could not be loaded</option>';}
    audience.addEventListener("change",()=>{specific.hidden=audience.value!=="user";});
    form.addEventListener("submit",async e=>{e.preventDefault();const targetUserIds=[...form.elements.targetUserIds.selectedOptions].map(o=>o.value);const body={audience:audience.value,targetUserIds,title:form.elements.title.value.trim(),message:form.elements.message.value.trim(),cityId};const button=form.querySelector("button[type=submit]");button.disabled=true;try{const {data,error}=await supabase.functions.invoke("admin-message",{body});if(error){let msg=error.message;try{const payload=await error.context?.clone?.().json?.();if(payload?.error)msg=payload.error;}catch{}throw new Error(msg);}showToast("Message sent to "+data.sentCount+" recipients.","success");form.reset();await loadSent();}catch(err){showToast(err.message||"Could not send message.","error");}finally{button.disabled=false;}});
    await loadSent();
    const inbox=await supabase.from("notifications").select("id,title,message,created_at,read_at").order("created_at",{ascending:false}).limit(50);
    const inboxSlot=slot.querySelector("#city-msg-inbox-list");
    inboxSlot.className="city-admin-message-list";
    inboxSlot.innerHTML=inbox.error?'<p>Inbox could not be loaded.</p>':(inbox.data||[]).length?(inbox.data||[]).map(n=>'<article class="city-admin-message-card"><div><strong>'+safe(n.title)+'</strong><span class="city-admin-status">'+(n.read_at?"Read":"Unread")+'</span></div><p>'+safe(n.message)+'</p><time>'+safe(dateLabel(n.created_at))+'</time></article>').join(""):'<p class="city-admin-empty-note">Your city admin inbox is clear.</p>';
  }
  async function loadSent() {
    const target=slot.querySelector("#city-msg-sent-list");if(!target)return;
    const result=await supabase.from("admin_messages").select("id,title,message,audience,created_at").eq("sender_id",user.id).eq("city_id",cityId).order("created_at",{ascending:false}).limit(100);
    if(result.error){target.textContent="Sent messages could not be loaded.";return;}
    const rows=result.data||[];
    target.innerHTML=rows.length?rows.map(m=>'<article class="city-admin-message-card" data-city-message="'+safe(m.id)+'"><div><strong>'+safe(m.title)+'</strong><span><button class="city-admin-text-button" data-city-edit="'+safe(m.id)+'">Edit</button> <button class="city-admin-text-button" data-city-readers="'+safe(m.id)+'">Who read it</button></span></div><p>'+safe(m.message)+'</p><small>'+safe(m.audience.replaceAll("_"," "))+' · '+safe(dateLabel(m.created_at))+'</small><form class="city-admin-modal-form city-admin-inline-message-edit" data-city-edit-form="'+safe(m.id)+'" hidden><label>Subject<input class="glass-input" name="title" maxlength="100" required value="'+safe(m.title)+'"></label><label>Message<textarea class="glass-input" name="message" maxlength="1500" rows="4" required>'+safe(m.message)+'</textarea></label><button class="btn btn-primary" type="submit">Save message</button></form><div class="city-admin-readers" id="city-readers-'+safe(m.id)+'" hidden></div></article>').join(""):'<p class="city-admin-empty-note">No city messages sent yet.</p>';
    target.addEventListener("click",async event=>{const edit=event.target.closest("[data-city-edit]");if(edit){const form=target.querySelector('[data-city-edit-form="'+CSS.escape(edit.dataset.cityEdit)+'"]');form.hidden=!form.hidden;return;}const b=event.target.closest("[data-city-readers]");if(!b)return;const box=target.querySelector("#city-readers-"+CSS.escape(b.dataset.cityReaders));box.hidden=!box.hidden;if(box.hidden)return;box.textContent="Loading readers…";const {data,error}=await supabase.from("admin_message_recipients").select("user_id,read_at").eq("message_id",b.dataset.cityReaders).not("read_at","is",null);if(error){box.textContent="Read information unavailable.";return;}const ids=(data||[]).map(x=>x.user_id);const names=people.filter(p=>ids.includes(p.id));box.innerHTML=names.length?names.map(p=>'<p>'+safe(p.full_name)+' · '+safe(p.email)+'</p>').join(""):'<p>No reads yet.</p>';});
    target.addEventListener("submit",async event=>{const form=event.target.closest("[data-city-edit-form]");if(!form)return;event.preventDefault();const button=form.querySelector("button[type=submit]");button.disabled=true;try{const {error}=await supabase.functions.invoke("admin-message",{body:{action:"edit",messageId:form.dataset.cityEditForm,title:form.elements.title.value.trim(),message:form.elements.message.value.trim()}});if(error){let msg=error.message;try{const payload=await error.context?.clone?.().json?.();if(payload?.error)msg=payload.error;}catch{}throw new Error(msg);}showToast("City message updated.","success");await loadSent();}catch(err){showToast(err.message||"Could not update message.","error");}finally{button.disabled=false;}});
  }

  container.querySelectorAll("[data-city-tab]").forEach(button=>button.addEventListener("click",()=>{activeTab=button.dataset.cityTab;container.querySelectorAll("[data-city-tab]").forEach(x=>{const selected=x===button;x.classList.toggle("active",selected);x.setAttribute("aria-current",selected?"page":"false");});renderers[activeTab]();}));
  slot.addEventListener("click",event=>{const b=event.target.closest("[data-open-tab]");if(!b)return;activeTab=b.dataset.openTab;container.querySelectorAll("[data-city-tab]").forEach(x=>{const selected=x.dataset.cityTab===activeTab;x.classList.toggle("active",selected);x.setAttribute("aria-current",selected?"page":"false");});renderers[activeTab]();});
  try{await loadData();}catch(err){slot.innerHTML='<div class="city-admin-empty"><h2>City workspace could not be loaded</h2><p>'+safe(err.message)+'</p></div>';}
}
