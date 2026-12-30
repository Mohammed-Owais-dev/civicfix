import { getState } from "../../../app/store.js";
import { getSupabaseClient } from "../../../services/supabase.client.js";
import { showToast } from "../../../components/toast/toast.js";
import { openModal, closeModal } from "../../../components/modal/modal.js";
import { escapeHtml } from "../../../utils/validators.js";

const safe = (value) => escapeHtml(value == null || value === "" ? "—" : String(value));
const dateLabel = (value) => value ? new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "—";
const statusLabel = (value) => String(value || "open").replaceAll("_", " ");
const statuses = ["open", "verified", "in_progress", "resolved", "rejected"];

export async function renderCityAdminView(container) {
  const { user } = getState();
  const supabase = getSupabaseClient();
  const cityId = user?.city_id;
  container.innerHTML = '<section class="city-admin-workspace animate-fade-up"><header class="city-admin-header"><div><span class="admin-eyebrow">CITY OPERATIONS</span><h1>City Administration</h1><p id="city-admin-subtitle">Loading your city workspace…</p></div><span class="city-admin-live"><i></i> City workspace</span></header><nav class="city-admin-nav" aria-label="City administration sections">' +
    [["overview","Overview"],["complaints","Complaints"],["departments","Departments"],["team","People"],["residents","Residents"],["analytics","Analytics"],["messages","Messaging"],["settings","City settings"]].map(([id,label],i)=>'<button type="button" class="'+(i===0?"active":"")+'" data-city-tab="'+id+'">'+label+'</button>').join("") +
    '</nav><div id="city-admin-content"><div class="admin-loading-surface">Loading city information…</div></div></section>';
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
    slot.innerHTML = '<div class="admin-loading-surface"><span class="admin-loading-spinner"></span>Refreshing city information…</div>';
    const results = await Promise.all([
      supabase.from("cities").select("id,name,state,is_active").eq("id",cityId).maybeSingle(),
      supabase.from("departments").select("id,name,category_key,created_at").eq("city_id",cityId).order("name"),
      supabase.from("profiles").select("id,full_name,email,role,department_id,created_at").eq("city_id",cityId).order("full_name"),
      supabase.from("issues").select("id,title,description,category,status,created_at,department_id,assigned_staff_id,reporter_id,latitude,longitude,resolution_note").eq("city_id",cityId).order("created_at",{ascending:false}).limit(500),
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
        '</section></div><section class="city-admin-panel city-admin-people-strip"><div><h3>City team</h3><p>People assigned to this city</p></div><div class="city-admin-team-counts"><span><strong>'+people.filter(p=>p.role==="department_head").length+'</strong> Heads</span><span><strong>'+people.filter(p=>p.role==="staff").length+'</strong> Staff</span><span><strong>'+people.filter(p=>p.role==="citizen").length+'</strong> Citizens</span></div></section>';
    },
    complaints() {
      slot.innerHTML = panelTitle("CITY SERVICE REQUESTS","Complaints","Review, assign and track reports in "+city.name+".")+
        '<section class="city-admin-panel"><div class="city-admin-filter-row"><input class="glass-input" id="city-issue-search" type="search" placeholder="Search complaints…"><select class="glass-input" id="city-issue-status"><option value="all">All statuses</option>'+statuses.map(s=>'<option value="'+s+'">'+safe(statusLabel(s))+'</option>').join("")+'</select><select class="glass-input" id="city-issue-dept"><option value="all">All departments</option>'+departments.map(d=>'<option value="'+safe(d.id)+'">'+safe(d.name)+'</option>').join("")+'</select></div><div class="city-admin-table-wrap"><table class="city-admin-table"><thead><tr><th>Complaint</th><th>Department</th><th>Assigned staff</th><th>Status</th><th>Reported</th><th></th></tr></thead><tbody id="city-issue-rows"></tbody></table></div></section>';
      const body=slot.querySelector("#city-issue-rows");
      const draw=()=>{
        const q=slot.querySelector("#city-issue-search").value.trim().toLowerCase(),st=slot.querySelector("#city-issue-status").value,dep=slot.querySelector("#city-issue-dept").value;
        const rows=issues.filter(i=>(!q||(i.title+" "+i.description).toLowerCase().includes(q))&&(st==="all"||i.status===st)&&(dep==="all"||i.department_id===dep));
        body.innerHTML=rows.length?rows.map(i=>'<tr><td><strong>'+safe(i.title)+'</strong><small class="city-admin-cell-sub">'+safe(i.category)+'</small></td><td>'+safe(deptName(i.department_id))+'</td><td>'+safe(personName(i.assigned_staff_id))+'</td><td><span class="city-admin-status status-'+safe(i.status)+'">'+safe(statusLabel(i.status))+'</span></td><td>'+safe(dateLabel(i.created_at))+'</td><td><button class="city-admin-text-button" data-manage-issue="'+safe(i.id)+'">Manage</button></td></tr>').join(""):'<tr><td colspan="6">No complaints match these filters.</td></tr>';
      };
      ["#city-issue-search","#city-issue-status","#city-issue-dept"].forEach(sel=>slot.querySelector(sel).addEventListener(sel==="#city-issue-search"?"input":"change",draw));
      body.addEventListener("click",e=>{const b=e.target.closest("[data-manage-issue]");if(b)manageIssue(issues.find(i=>i.id===b.dataset.manageIssue));});
      draw();
    },
    departments() {
      slot.innerHTML = panelTitle("ORGANISATION","Departments","Create and maintain the departments operating in your city.",'<button type="button" class="btn btn-primary" id="city-add-dept">Add department</button>')+
        '<div class="city-admin-card-grid">'+(departments.length?departments.map(d=>{const members=people.filter(p=>p.department_id===d.id);const head=members.find(p=>p.role==="department_head");return '<article class="city-admin-department-card"><div class="city-admin-dept-card-top"><span class="city-admin-dept-symbol">▦</span><span class="city-admin-dept-total">'+members.length+' members</span></div><h3>'+safe(d.name)+'</h3><p>'+safe(d.category_key||"General")+'</p><div class="city-admin-dept-lead"><span>Department Head</span><strong>'+safe(head?.full_name||"Not assigned")+'</strong></div><div class="city-admin-dept-card-foot">'+members.filter(p=>p.role==="staff").length+' staff · '+issues.filter(i=>i.department_id===d.id).length+' complaints</div><button class="city-admin-text-button" data-edit-dept="'+safe(d.id)+'">Edit department</button></article>';}).join(""):'<div class="city-admin-empty">No departments found for this city.</div>')+'</div>';
      slot.querySelector("#city-add-dept").addEventListener("click",()=>departmentModal());
      slot.querySelectorAll("[data-edit-dept]").forEach(b=>b.addEventListener("click",()=>departmentModal(departments.find(d=>d.id===b.dataset.editDept))));
    },
    team() {
      const team=people.filter(p=>p.role==="department_head"||p.role==="staff");
      slot.innerHTML = panelTitle("CITY DIRECTORY","People & teams","Manage department heads and staff assigned to "+city.name+".",'<button type="button" class="btn btn-primary" id="city-invite-person">Invite team member</button>')+
        '<section class="city-admin-panel"><div class="city-admin-filter-row"><input class="glass-input" id="city-team-search" type="search" placeholder="Search name or email…"><select class="glass-input" id="city-team-role"><option value="all">All team roles</option><option value="department_head">Department Head</option><option value="staff">Staff</option></select></div><div class="city-admin-table-wrap"><table class="city-admin-table"><thead><tr><th>Name</th><th>Role</th><th>Department</th><th>Email</th><th></th></tr></thead><tbody id="city-team-rows"></tbody></table></div></section>';
      slot.querySelector("#city-invite-person").addEventListener("click",()=>teamModal());
      const body=slot.querySelector("#city-team-rows");
      const draw=()=>{const q=slot.querySelector("#city-team-search").value.toLowerCase(),role=slot.querySelector("#city-team-role").value;const rows=team.filter(p=>(role==="all"||p.role===role)&&(!q||(p.full_name+" "+p.email).toLowerCase().includes(q)));body.innerHTML=rows.length?rows.map(p=>'<tr><td><strong>'+safe(p.full_name)+'</strong></td><td><span class="city-admin-role">'+(p.role==="department_head"?"Department Head":"Staff")+'</span></td><td>'+safe(deptName(p.department_id))+'</td><td>'+safe(p.email)+'</td><td><button class="city-admin-text-button" data-edit-person="'+safe(p.id)+'">Change role</button></td></tr>').join(""):'<tr><td colspan="5">No team members found.</td></tr>';};
      slot.querySelector("#city-team-search").addEventListener("input",draw);slot.querySelector("#city-team-role").addEventListener("change",draw);
      body.addEventListener("click",e=>{const b=e.target.closest("[data-edit-person]");if(b)teamModal(people.find(p=>p.id===b.dataset.editPerson));});draw();
    },
    residents() {
      const residents=people.filter(p=>p.role==="citizen");
      slot.innerHTML=panelTitle("CITY RESIDENTS","Residents","Assign existing CivicFix citizen accounts to "+city.name+".",'<button type="button" class="btn btn-primary" id="city-assign-resident">Assign resident</button>')+
        '<section class="city-admin-panel"><div class="city-admin-table-wrap"><table class="city-admin-table"><thead><tr><th>Resident</th><th>Email</th><th>Joined</th></tr></thead><tbody>'+(residents.length?residents.map(p=>'<tr><td><strong>'+safe(p.full_name)+'</strong></td><td>'+safe(p.email)+'</td><td>'+safe(dateLabel(p.created_at))+'</td></tr>').join(""):'<tr><td colspan="3">No residents are assigned to this city yet.</td></tr>')+'</tbody></table></div></section>';
      slot.querySelector("#city-assign-resident").addEventListener("click",()=>openModal({title:"Assign an existing resident",contentHtml:'<form id="city-resident-form" class="city-admin-modal-form"><p class="city-admin-panel-subtitle">Enter the email address used by the resident's existing CivicFix account. This does not create a new account.</p><label>Resident email<input class="glass-input" type="email" name="email" required placeholder="resident@example.com"></label><button class="btn btn-primary" type="submit">Assign to this city</button></form>',onMount(root){root.querySelector("form").addEventListener("submit",async e=>{e.preventDefault();const button=e.currentTarget.querySelector("button");button.disabled=true;try{const {data,error}=await supabase.functions.invoke("invite-user",{body:{action:"assign_citizen",email:e.currentTarget.elements.email.value.trim()}});if(error){let msg=error.message;try{const payload=await error.context?.clone?.().json?.();if(payload?.error)msg=payload.error;}catch{}throw new Error(msg);}showToast("Resident assigned to this city.","success");closeModal();await loadData();}catch(err){showToast(err.message||"Could not assign resident.","error");}finally{button.disabled=false;}});}}));
    },
    analytics() {
      const total=issues.length||1, rows=statuses.map(s=>({label:statusLabel(s),value:countStatus(s)}));
      slot.innerHTML=panelTitle("PERFORMANCE","City analytics","Complaint trends and department workload for "+city.name+".")+
        '<div class="city-admin-analytics-grid"><section class="city-admin-panel"><h3>Complaint status distribution</h3><p class="city-admin-panel-subtitle">Current city-wide status breakdown</p>'+rows.map(r=>'<div class="city-admin-bar-row"><div><strong>'+safe(r.label)+'</strong><span>'+r.value+' · '+Math.round(r.value/total*100)+'%</span></div><div class="city-admin-bar-track"><i style="width:'+Math.round(r.value/total*100)+'%"></i></div></div>').join("")+'</section><section class="city-admin-panel"><h3>Department workload</h3><p class="city-admin-panel-subtitle">Reports and unresolved items by department</p>'+(departments.length?departments.map(d=>{const all=issues.filter(i=>i.department_id===d.id),pending=all.filter(i=>i.status!=="resolved"&&i.status!=="rejected").length;return '<div class="city-admin-bar-row"><div><strong>'+safe(d.name)+'</strong><span>'+pending+' unresolved / '+all.length+'</span></div><div class="city-admin-bar-track"><i style="width:'+Math.round(pending/Math.max(1,all.length)*100)+'%"></i></div></div>';}).join(""):'<p class="city-admin-empty-note">No department data yet.</p>')+'</section></div>';
    },
    messages() { renderMessages(); },
    settings() {
      slot.innerHTML=panelTitle("CITY CONFIGURATION","City settings","Update the city profile assigned to your account.")+
        '<form class="city-admin-panel city-admin-settings-form" id="city-settings-form"><label>City name<input class="glass-input" name="name" required maxlength="100" value="'+safe(city.name)+'"></label><label>State<input class="glass-input" name="state" maxlength="100" value="'+escapeHtml(city.state||"")+'"></label><div class="city-admin-settings-status"><span>Workspace status</span><strong>'+(city.is_active?"Active":"Inactive")+'</strong></div><button class="btn btn-primary" type="submit">Save city settings</button><p class="city-admin-panel-subtitle">City Admins cannot change the city assignment or manage other cities.</p></form>';
      slot.querySelector("#city-settings-form").addEventListener("submit",async e=>{e.preventDefault();const f=e.currentTarget;const button=f.querySelector("button");button.disabled=true;try{const {error}=await supabase.from("cities").update({name:f.elements.name.value.trim(),state:f.elements.state.value.trim()||null}).eq("id",cityId);if(error)throw error;showToast("City settings updated.","success");await loadData();}catch(err){showToast(err.message||"Could not update city settings.","error");}finally{button.disabled=false;}});
    }
  };

  async function departmentModal(dept=null) {
    openModal({title:dept?"Edit department":"Add department",contentHtml:'<form id="city-dept-form" class="city-admin-modal-form"><label>Department name<input class="glass-input" name="name" maxlength="100" required value="'+safe(dept?.name||"")+'" placeholder="e.g. Roads & Infrastructure"></label><label>Category key<input class="glass-input" name="category_key" maxlength="80" required value="'+safe(dept?.category_key||"")+'" placeholder="e.g. roads"></label><button class="btn btn-primary" type="submit">'+(dept?"Save changes":"Create department")+'</button></form>',onMount(root){root.querySelector("form").addEventListener("submit",async e=>{e.preventDefault();const f=e.currentTarget;const values={name:f.elements.name.value.trim(),category_key:f.elements.category_key.value.trim(),city_id:cityId};try{const result=dept?await supabase.from("departments").update({name:values.name,category_key:values.category_key}).eq("id",dept.id).eq("city_id",cityId):await supabase.from("departments").insert(values);if(result.error)throw result.error;showToast(dept?"Department updated.":"Department created.","success");closeModal();await loadData();}catch(err){showToast(err.message||"Could not save department.","error");}});}});
  }
  function teamModal(person=null) {
    openModal({title:person?"Update team member":"Invite team member",contentHtml:'<form id="city-team-form" class="city-admin-modal-form"><label>Full name<input class="glass-input" name="fullName" required value="'+safe(person?.full_name||"")+'"></label><label>Work email<input class="glass-input" name="email" type="email" required value="'+safe(person?.email||"")+'" '+(person?"readonly":"")+'></label><label>Role<select class="glass-input" name="role"><option value="department_head" '+(person?.role==="department_head"?"selected":"")+'>Department Head</option><option value="staff" '+(person?.role==="staff"?"selected":"")+'>Staff</option></select></label><label>Department<select class="glass-input" name="departmentId" required><option value="">Choose department</option>'+departments.map(d=>'<option value="'+safe(d.id)+'" '+(person?.department_id===d.id?"selected":"")+'>'+safe(d.name)+'</option>').join("")+'</select></label><button class="btn btn-primary" type="submit">'+(person?"Update team member":"Send invitation")+'</button></form>',onMount(root){root.querySelector("form").addEventListener("submit",async e=>{e.preventDefault();const f=e.currentTarget;const body={fullName:f.elements.fullName.value.trim(),email:f.elements.email.value.trim(),role:f.elements.role.value,departmentId:f.elements.departmentId.value};try{const {data,error}=await supabase.functions.invoke("invite-user",{body});if(error){let message=error.message;try{const payload=await error.context?.clone?.().json?.();if(payload?.error)message=payload.error;}catch{}throw new Error(message);}showToast(person?(data?.existingUser?"Team member role updated.":"Team member updated."):(data?.existingUser?"Existing account assigned to this team.":"Invitation sent."),"success");closeModal();await loadData();}catch(err){showToast(err.message||"Could not save team member.","error");}});}});
  }
  async function manageIssue(issue) {
    if(!issue)return;
    const staff=people.filter(p=>p.role==="staff"&&p.department_id===issue.department_id);
    openModal({title:"Manage complaint",contentHtml:'<form id="city-issue-form" class="city-admin-modal-form"><div class="city-admin-issue-detail"><strong>'+safe(issue.title)+'</strong><p>'+safe(issue.description)+'</p></div><label>Department<select class="glass-input" name="departmentId"><option value="">Unassigned</option>'+departments.map(d=>'<option value="'+safe(d.id)+'" '+(issue.department_id===d.id?"selected":"")+'>'+safe(d.name)+'</option>').join("")+'</select></label><label>Assigned staff<select class="glass-input" name="assignedStaffId"><option value="">Unassigned</option>'+staff.map(p=>'<option value="'+safe(p.id)+'" '+(issue.assigned_staff_id===p.id?"selected":"")+'>'+safe(p.full_name)+'</option>').join("")+'</select></label><label>Status<select class="glass-input" name="status">'+statuses.map(s=>'<option value="'+s+'" '+(issue.status===s?"selected":"")+'>'+safe(statusLabel(s))+'</option>').join("")+'</select></label><label>Resolution note<textarea class="glass-input" name="resolutionNote" rows="3">'+safe(issue.resolution_note||"")+'</textarea></label><button class="btn btn-primary" type="submit">Save complaint update</button></form>',onMount(root){const form=root.querySelector("form");form.elements.departmentId.addEventListener("change",()=>{const selected=departments.find(d=>d.id===form.elements.departmentId.value);const list=people.filter(p=>p.role==="staff"&&p.department_id===selected?.id);form.elements.assignedStaffId.innerHTML='<option value="">Unassigned</option>'+list.map(p=>'<option value="'+safe(p.id)+'">'+safe(p.full_name)+'</option>').join("");});form.addEventListener("submit",async e=>{e.preventDefault();const f=e.currentTarget;try{const dep=f.elements.departmentId.value||null,staffId=f.elements.assignedStaffId.value||null;const {error}=await supabase.from("issues").update({department_id:dep,assigned_staff_id:staffId,status:f.elements.status.value,resolution_note:f.elements.resolutionNote.value.trim()||null,updated_at:new Date().toISOString()}).eq("id",issue.id).eq("city_id",cityId);if(error)throw error;showToast("Complaint updated.","success");closeModal();await loadData();}catch(err){showToast(err.message||"Could not update complaint.","error");}});}});
  }
  async function renderMessages() {
    slot.innerHTML=panelTitle("CITY COMMUNICATIONS","Messaging centre","Send announcements to your city and track message reads.")+
      '<div class="city-admin-message-tabs"><button type="button" class="active" data-msg-tab="compose">Compose</button><button type="button" data-msg-tab="sent">Sent messages</button><button type="button" data-msg-tab="inbox">Inbox</button></div>'+
      '<section id="city-msg-compose" class="city-admin-panel"><form id="city-msg-form" class="city-admin-modal-form"><label>Send to<select class="glass-input" name="audience"><option value="citizens">All citizens</option><option value="all_users">Everyone in my city</option><option value="department_heads">Department Heads</option><option value="staff">Staff</option><option value="user">Specific team members</option></select></label><div id="city-msg-specific" hidden><label>Recipients<select class="glass-input" name="targetUserIds" multiple size="5">'+people.map(p=>'<option value="'+safe(p.id)+'">'+safe(p.full_name)+' · '+safe(p.email)+'</option>').join("")+'</select></label></div><label>Subject<input class="glass-input" name="title" maxlength="100" required></label><label>Message<textarea class="glass-input" name="message" maxlength="1500" rows="5" required></textarea></label><button class="btn btn-primary" type="submit">Send city message</button></form></section><section id="city-msg-sent" class="city-admin-panel" hidden><div id="city-msg-sent-list" class="admin-loading-surface">Loading sent messages…</div></section><section id="city-msg-inbox" class="city-admin-panel" hidden><div id="city-msg-inbox-list" class="admin-loading-surface">Loading inbox…</div></section>';
    const tabs=slot.querySelectorAll("[data-msg-tab]"), panels={compose:slot.querySelector("#city-msg-compose"),sent:slot.querySelector("#city-msg-sent"),inbox:slot.querySelector("#city-msg-inbox")};
    tabs.forEach(t=>t.addEventListener("click",()=>{tabs.forEach(x=>x.classList.toggle("active",x===t));Object.entries(panels).forEach(([k,p])=>p.hidden=k!==t.dataset.msgTab);}));
    const form=slot.querySelector("#city-msg-form"), audience=form.elements.audience, specific=slot.querySelector("#city-msg-specific");
    audience.addEventListener("change",()=>{specific.hidden=audience.value!=="user";});
    form.addEventListener("submit",async e=>{e.preventDefault();const targetUserIds=[...form.elements.targetUserIds.selectedOptions].map(o=>o.value);const body={audience:audience.value,targetUserIds,title:form.elements.title.value.trim(),message:form.elements.message.value.trim(),cityId};const button=form.querySelector("button[type=submit]");button.disabled=true;try{const {data,error}=await supabase.functions.invoke("admin-message",{body});if(error){let msg=error.message;try{const payload=await error.context?.clone?.().json?.();if(payload?.error)msg=payload.error;}catch{}throw new Error(msg);}showToast("Message sent to "+data.sentCount+" recipients.","success");form.reset();await loadSent();}catch(err){showToast(err.message||"Could not send message.","error");}finally{button.disabled=false;}});
    await loadSent();
    const inbox=await supabase.from("notifications").select("id,title,message,created_at,read_at").order("created_at",{ascending:false}).limit(50);
    const inboxSlot=slot.querySelector("#city-msg-inbox-list");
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

  container.querySelectorAll("[data-city-tab]").forEach(button=>button.addEventListener("click",()=>{activeTab=button.dataset.cityTab;container.querySelectorAll("[data-city-tab]").forEach(x=>x.classList.toggle("active",x===button));renderers[activeTab]();}));
  slot.addEventListener("click",event=>{const b=event.target.closest("[data-open-tab]");if(!b)return;activeTab=b.dataset.openTab;container.querySelectorAll("[data-city-tab]").forEach(x=>x.classList.toggle("active",x.dataset.cityTab===activeTab));renderers[activeTab]();});
  try{await loadData();}catch(err){slot.innerHTML='<div class="city-admin-empty"><h2>City workspace could not be loaded</h2><p>'+safe(err.message)+'</p></div>';}
}
