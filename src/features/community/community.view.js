import { getSupabaseClient } from "../../services/supabase.client.js";
import { getState } from "../../app/store.js";
import { CATEGORIES } from "../../config/constants.js";
import { fetchIssues } from "../issues/issues.api.js";
import { renderIssueCardHtml, openIssueDetail } from "../issues/issues.view.js";
import { createMapInstance, plotIssuesOnMap, fitMapToIssues } from "../map/map.service.js";
import { icon } from "../../components/icons/icons.js";
import { showToast } from "../../components/toast/toast.js";

const labels = { open:"Open", verified:"Verified", in_progress:"In progress", resolved:"Resolved", rejected:"Closed" };
const colors = { open:"#ef4444", verified:"#3b82f6", in_progress:"#f59e0b", resolved:"#10b981", rejected:"#64748b" };
let activeNotificationChannel = null;
const fmt = value => new Intl.NumberFormat().format(Number(value) || 0);
const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
function header(kicker,title,description,ico) {
  return '<header class="community-heading"><span class="community-heading-icon">'+icon(ico,23)+'</span><div><small>'+kicker+'</small><h1>'+title+'</h1><p>'+description+'</p></div></header>';
}
function errorBox(container,error) {
  const target=container.querySelector(".community-content");
  if(target) target.innerHTML='<div class="glass-panel community-empty">'+esc(error?.message || "Unable to load this section. Please try again.")+'</div>';
}


function communitySkeleton(kind) {
  const block = (cls="") => '<span class="cf-skeleton '+cls+'" aria-hidden="true"></span>';
  if (kind==="explore") return '<div class="community-loading" role="status" aria-label="Loading Explore Map"><div class="cf-skeleton cf-skeleton-filter"></div><div class="cf-skeleton cf-skeleton-map"></div><div class="cf-skeleton-grid">'+Array.from({length:3},()=>'<div class="cf-skeleton-card">'+block("cf-skeleton-thumb")+block("cf-skeleton-line")+block("cf-skeleton-line short")+'</div>').join("")+'</div></div>';
  if (kind==="impact") return '<div class="community-loading" role="status" aria-label="Loading Community Impact"><div class="cf-skeleton-grid stats">'+Array.from({length:4},()=>'<div class="cf-skeleton-card stat">'+block("cf-skeleton-icon")+block("cf-skeleton-number")+block("cf-skeleton-line short")+'</div>').join("")+'</div><div class="cf-skeleton-section">'+block("cf-skeleton-line")+block("cf-skeleton-line short")+block("cf-skeleton-bar")+block("cf-skeleton-bar")+block("cf-skeleton-bar")+'</div><div class="cf-skeleton-section">'+block("cf-skeleton-line")+block("cf-skeleton-line short")+block("cf-skeleton-bar")+block("cf-skeleton-bar")+'</div></div>';
  return '<div class="community-loading" role="status" aria-label="Loading Help and Support"><div class="cf-skeleton-grid help">'+Array.from({length:4},()=>'<div class="cf-skeleton-card help-card">'+block("cf-skeleton-icon")+block("cf-skeleton-line")+block("cf-skeleton-line short")+'</div>').join("")+'</div><div class="cf-skeleton-section faq">'+block("cf-skeleton-line")+block("cf-skeleton-line short")+block("cf-skeleton-bar")+block("cf-skeleton-bar")+block("cf-skeleton-bar")+block("cf-skeleton-bar")+'</div></div>';
}

export async function renderExploreMapView(container) {
  container.innerHTML='<section class="community-page animate-fade-up is-loading">'+header("DISCOVER YOUR AREA","Explore Map","Find reported civic issues and see their latest status.","map")+
    '<div class="community-loading-wrap">'+communitySkeleton("explore")+'</div><div class="community-filters glass-panel"><input id="explore-search" class="glass-input" type="search" placeholder="Search reports…" aria-label="Search reports"><select id="explore-category" class="glass-input" aria-label="Filter category"><option value="all">All categories</option>'+CATEGORIES.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.id.replaceAll("_"," "))+'</option>').join("")+'</select><select id="explore-status" class="glass-input" aria-label="Filter status"><option value="all">All statuses</option>'+Object.keys(labels).map(k=>'<option value="'+k+'">'+labels[k]+'</option>').join("")+'</select></div>'+
    '<section class="glass-panel community-map-card"><div class="community-panel-head"><div><h2>Issue locations</h2><p id="explore-count">Loading reports…</p></div><button id="explore-fit" class="community-icon-btn" type="button" aria-label="Fit all markers" title="Show all markers">'+icon("locate",18)+'</button></div><div id="explore-map" class="community-map"></div><div class="community-legend">'+Object.keys(labels).map(k=>'<span><i style="--dot:'+colors[k]+'"></i>'+labels[k]+'</span>').join("")+'</div></section>'+
    '<div class="community-panel-head community-results-head"><div><h2>Matching reports</h2><p>Select a report to view its details.</p></div><strong id="explore-total" class="community-count">—</strong></div><div id="explore-results" class="community-content community-issue-grid"><div class="community-empty glass-panel">Loading reports…</div></div></section>';
  let all=[], shown=[], mapRef=null;
  const results=container.querySelector("#explore-results");
  const draw=()=>{
    const q=container.querySelector("#explore-search").value.trim().toLowerCase();
    const cat=container.querySelector("#explore-category").value;
    const status=container.querySelector("#explore-status").value;
    shown=all.filter(i=>(cat==="all"||i.category===cat)&&(status==="all"||i.status===status)&&(!q||[i.title,i.description,i.address_text].some(v=>String(v||"").toLowerCase().includes(q))));
    container.querySelector("#explore-count").textContent=fmt(shown.length)+" matching reports";
    container.querySelector("#explore-total").textContent=fmt(shown.length);
    results.innerHTML=shown.length?shown.slice(0,15).map(renderIssueCardHtml).join(""):'<div class="glass-panel community-empty">No reports match these filters.</div>';
    results.querySelectorAll("[data-issue-id]").forEach(card=>card.addEventListener("click",()=>{const issue=shown.find(i=>i.id===card.dataset.issueId);if(issue)openIssueDetail(issue,load);}));
    if(mapRef){plotIssuesOnMap(mapRef.layerGroup,shown,issue=>openIssueDetail(issue,load));if(shown.length)fitMapToIssues(mapRef.map,shown);}
  };
  const load=async()=>{
    try {
      all=await fetchIssues();
      container.querySelector(".community-loading-wrap")?.remove(); container.querySelector(".community-page")?.classList.remove("is-loading");
      if(!mapRef){const first=all.find(i=>Number.isFinite(Number(i.latitude))&&Number.isFinite(Number(i.longitude)));mapRef=createMapInstance("explore-map",first?[Number(first.latitude),Number(first.longitude)]:[16.5,80.64],7);}
      draw();requestAnimationFrame(()=>mapRef.map.invalidateSize({pan:false}));
    } catch(error){container.querySelector(".community-loading-wrap")?.remove();container.querySelector(".community-page")?.classList.remove("is-loading");errorBox(container,error);showToast(error.message||"Could not load reports","error");}
  };
  ["#explore-search","#explore-category","#explore-status"].forEach(sel=>container.querySelector(sel).addEventListener(sel==="#explore-search"?"input":"change",draw));
  container.querySelector("#explore-fit").addEventListener("click",()=>{if(shown.length)fitMapToIssues(mapRef?.map,shown);});
  await load();
}

export async function renderCommunityImpactView(container) {
  container.innerHTML='<section class="community-page animate-fade-up is-loading">'+header("OPEN & TRANSPARENT","Community Impact","See how reports are progressing across your community.","dashboard")+
    '<div class="community-loading-wrap">'+communitySkeleton("impact")+'</div><div id="impact-stats" class="community-content community-stats"></div>'+
    '<section class="glass-panel community-section"><div class="community-panel-head"><div><h2>Report status</h2><p>Current progress across all available reports.</p></div></div><div id="impact-status" class="community-content community-bars"></div></section>'+
    '<section class="glass-panel community-section"><div class="community-panel-head"><div><h2>Department progress</h2><p>Resolved reports compared with assigned reports.</p></div></div><div id="impact-departments" class="community-content community-bars"></div></section>'+
    '<p class="community-footnote">Figures are calculated from the reports available in CivicFix when this page loads.</p><a class="community-help-link" href="/help" data-link>Need help using CivicFix? Visit Help & Support '+icon("arrow-right",15)+'</a></section>';
  try {
    const issues=await fetchIssues(), total=issues.length;
    container.querySelector(".community-loading-wrap")?.remove(); container.querySelector(".community-page")?.classList.remove("is-loading");
    const resolved=issues.filter(i=>i.status==="resolved").length;
    const active=issues.filter(i=>["open","verified","in_progress"].includes(i.status)).length;
    const support=issues.reduce((sum,i)=>sum+Number(i.upvotes_count||0),0);
    const stats=[["Total reports",total,"clipboard"],["Resolved",resolved,"check"],["Active reports",active,"activity"],["Community support",support,"users"]];
    container.querySelector("#impact-stats").innerHTML=stats.map(([name,value,ico])=>'<article class="glass-panel community-stat"><span>'+icon(ico,19)+'</span><strong>'+fmt(value)+'</strong><small>'+name+'</small></article>').join("");
    container.querySelector("#impact-status").innerHTML=Object.keys(labels).map(key=>{
      const count=issues.filter(i=>i.status===key).length, pct=total?Math.round(count/total*100):0;
      return '<div class="community-bar-row"><div><span><i style="--dot:'+colors[key]+'"></i>'+labels[key]+'</span><strong>'+fmt(count)+'</strong></div><div class="community-bar"><i style="width:'+pct+'%;--bar:'+colors[key]+'"></i></div></div>';
    }).join("");
    const depts=new Map();
    issues.forEach(issue=>{const name=issue.departments?.name||"Unassigned";const item=depts.get(name)||{total:0,resolved:0};item.total++;if(issue.status==="resolved")item.resolved++;depts.set(name,item);});
    const rows=[...depts.entries()].sort((a,b)=>b[1].total-a[1].total);
    container.querySelector("#impact-departments").innerHTML=rows.length?rows.map(([name,d])=>'<div class="community-bar-row"><div><span>'+esc(name)+'</span><strong>'+d.resolved+' / '+d.total+' resolved</strong></div><div class="community-bar"><i style="width:'+(d.total?Math.round(d.resolved/d.total*100):0)+'%;--bar:var(--color-success)"></i></div></div>').join(""):'<p class="community-muted">Department progress will appear when reports are assigned.</p>';
  } catch(error){container.querySelector(".community-loading-wrap")?.remove();container.querySelector(".community-page")?.classList.remove("is-loading");errorBox(container,error);}
}

export async function renderNotificationsView(container) {
  const user=getState().user;
  container.innerHTML='<section class="community-page animate-fade-up">'+header("YOUR UPDATES","Notifications","Stay informed when reports and assignments change.","bell")+
    '<div class="community-content"><div class="glass-panel community-empty">'+(user?'Loading your notifications…':'Sign in to view notifications about your reports and assignments.')+'</div></div></section>';
  if(!user){const target=container.querySelector(".community-empty");target.innerHTML='Sign in to view your personal notifications. <a href="/login" data-link>Sign in</a>';return;}
  const supabase=getSupabaseClient();
  const target=container.querySelector(".community-content");
  let items=[];
  const draw=()=>{
    const unread=items.filter(i=>!i.read_at).length;
    target.innerHTML='<div class="glass-panel community-notification-toolbar"><span>'+ (unread?fmt(unread)+' unread':'You are all caught up')+'</span><button id="notification-read-all" class="btn btn-glass" type="button" '+(unread?'':'disabled')+'>Mark all as read</button></div>'+
      (items.length?'<div class="community-notification-list">'+items.map(i=>'<article class="glass-panel community-notification '+(i.read_at?'is-read':'is-unread')+'"><span class="community-notification-icon">'+icon(i.type==="issue_resolved"?"check":i.type==="issue_assigned"?"clipboard":"bell",19)+'</span><div><strong>'+esc(i.title)+'</strong><p>'+esc(i.message)+'</p><time>'+new Date(i.created_at).toLocaleString()+'</time></div>'+(i.read_at?'':'<button class="community-icon-btn" data-read="'+i.id+'" type="button" title="Mark as read" aria-label="Mark as read">'+icon("check",17)+'</button>')+'</article>').join("")+'</div>':'<div class="glass-panel community-empty">No notifications yet. Updates will appear here when a report changes.</div>');
    target.querySelectorAll("[data-read]").forEach(btn=>btn.addEventListener("click",()=>markRead(btn.dataset.read)));
    target.querySelector("#notification-read-all")?.addEventListener("click",markAll);
  };
  const load=async()=>{
    const {data,error}=await supabase.from("notifications").select("id,type,title,message,created_at,read_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(100);
    if(error)throw error;items=data||[];draw();
  };
  const markRead=async id=>{
    const now=new Date().toISOString(),{error}=await supabase.from("notifications").update({read_at:now}).eq("id",id).eq("user_id",user.id);
    if(error){showToast(error.message,"error");return;}items=items.map(i=>i.id===id?{...i,read_at:now}:i);draw();
  };
  const markAll=async()=>{
    const now=new Date().toISOString(),{error}=await supabase.from("notifications").update({read_at:now}).eq("user_id",user.id).is("read_at",null);
    if(error){showToast(error.message,"error");return;}items=items.map(i=>({...i,read_at:i.read_at||now}));draw();
  };
  try {
    await load();
    if(activeNotificationChannel) await supabase.removeChannel(activeNotificationChannel);
    activeNotificationChannel=supabase.channel("civicfix-notifications-"+user.id).on("postgres_changes",{event:"INSERT",schema:"public",table:"notifications",filter:"user_id=eq."+user.id},payload=>{items.unshift(payload.new);items=items.slice(0,100);draw();}).subscribe();
  } catch(error){errorBox(container,error);}
}

export function renderHelpSupportView(container) {
  const faqs=[
    ["How do I report an issue?","Open Report an Issue, allow access to your current location, capture one or two current photos, choose a category, and submit."],
    ["Can I upload an old photo?","No. CivicFix requires photos captured using the live camera on the report page."],
    ["How can I track a report?","Open My Reports to see its current status. Notifications appear when the department updates it."],
    ["What do the statuses mean?","Open means submitted; Verified means checked; In progress means work has started; Resolved means marked fixed; Closed means not accepted."],
    ["Why is location required?","The location helps the department find the reported issue. You can review the map before submitting."],
    ["How can I support an existing report?","Open the report and select Me Too to show that the issue also affects your area."],
    ["How do I protect my account?","Never share your password or one-time codes. Use the password recovery option if you cannot sign in."]
  ];
  container.innerHTML='<section class="community-page animate-fade-up is-loading">'+header("CIVICFIX GUIDE","Help & Support","Clear answers to help you use CivicFix with confidence.","info") + '<div class="community-loading-wrap">'+communitySkeleton("help")+'</div></section>';
  const loadingPage = container.querySelector(".community-page");
  window.setTimeout(() => {
    if (!loadingPage?.isConnected || !container.querySelector(".community-loading-wrap")) return;
      container.innerHTML='<section class="community-page animate-fade-up">'+header("CIVICFIX GUIDE","Help & Support","Clear answers to help you use CivicFix with confidence.","info")+
    '<div class="community-help-cards"><a class="glass-panel" href="/report" data-link><span>'+icon("camera",21)+'</span><strong>Report an issue</strong><small>Start a new civic report</small></a><a class="glass-panel" href="/my-reports" data-link><span>'+icon("clipboard",21)+'</span><strong>Track reports</strong><small>Check your submissions</small></a><a class="glass-panel" href="/notifications" data-link><span>'+icon("bell",21)+'</span><strong>Notifications</strong><small>See important updates</small></a><a class="glass-panel" href="/community-impact" data-link><span>'+icon("dashboard",21)+'</span><strong>Community Impact</strong><small>Explore community progress</small></a></div>'+
    '<section class="glass-panel community-section"><div class="community-panel-head"><div><h2>Frequently asked questions</h2><p>Tap a question to see the answer.</p></div></div><div class="community-faq-list">'+faqs.map((f,i)=>'<details '+(i===0?'open':'')+'><summary>'+esc(f[0])+'<span>'+icon("chevron-down",17)+'</span></summary><p>'+esc(f[1])+'</p></details>').join("")+'</div></section>'+
    '<div class="glass-panel community-support-note"><span>'+icon("info",19)+'</span><div><strong>Need personal assistance?</strong><p>Contact your local CivicFix administrator through your department or organization. A public support email or phone number has not been configured yet.</p></div></div></section>';
  }, 480);
}
