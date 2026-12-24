import { ENV } from "../../config/env.js";
import { CATEGORIES, ISSUE_STATUS } from "../../config/constants.js";
import { t } from "../../services/i18n.service.js";

const STATUS_COLORS = { open:"#ef4444", verified:"#3b82f6", in_progress:"#f59e0b", resolved:"#10b981", rejected:"#64748b" };
function safeText(value="") {
  return String(value).replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}

export function createMapInstance(elementId, center=ENV.DEFAULT_MAP_CENTER, zoom=ENV.DEFAULT_MAP_ZOOM) {
  const map = L.map(elementId, { zoomControl:false, scrollWheelZoom:true, preferCanvas:true, tap:true }).setView(center, zoom);
  L.control.zoom({ position:"bottomright" }).addTo(map);
  L.control.scale({ position:"bottomleft", metric:true, imperial:false, maxWidth:110 }).addTo(map);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
    maxZoom:19, detectRetina:true
  }).addTo(map);
  return { map, layerGroup:L.layerGroup().addTo(map) };
}

export function fitMapToIssues(map, issues=[]) {
  if (!map) return;
  const points=issues.filter(i=>Number.isFinite(Number(i.latitude))&&Number.isFinite(Number(i.longitude)))
    .map(i=>[Number(i.latitude),Number(i.longitude)]);
  if(points.length===1) map.flyTo(points[0],Math.max(map.getZoom(),15),{duration:.7});
  else if(points.length>1) map.flyToBounds(L.latLngBounds(points),{padding:[48,48],maxZoom:15,duration:.8});
}

export function locateUserOnMap(map) {
  if(!map||!navigator.geolocation) return Promise.reject(new Error("Location is not available on this device."));
  return new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(({coords})=>{
    const point=[coords.latitude,coords.longitude];
    map.flyTo(point,16,{duration:.8});
    resolve(point);
  },()=>reject(new Error("Could not get your location. Please allow location access.")),
  {enableHighAccuracy:true,timeout:10000,maximumAge:60000}));
}

export function plotIssuesOnMap(layerGroup, issues, onIssueClick) {
  if(!layerGroup) return;
  layerGroup.clearLayers();
  issues.forEach(issue=>{
    const lat=Number(issue.latitude), lon=Number(issue.longitude);
    if(!Number.isFinite(lat)||!Number.isFinite(lon)) return;
    const cat=CATEGORIES.find(c=>c.id===issue.category);
    const color=STATUS_COLORS[issue.status]||STATUS_COLORS.open;
    const categoryName=cat?t("cat_"+cat.id):"Civic issue";
    const statusName=ISSUE_STATUS?.[issue.status]?t("status_"+issue.status):String(issue.status||"Open");
    const marker=L.marker([lat,lon],{
      icon:L.divIcon({className:"cf-map-marker-host",html:`<span class="cf-map-marker" style="--marker-color:${color}"><span class="cf-map-marker-core"></span><span class="cf-map-marker-pulse"></span></span>`,iconSize:[34,42],iconAnchor:[17,36],tooltipAnchor:[0,-34]}),
      keyboard:true,title:issue.title||categoryName,riseOnHover:true
    });
    marker.bindTooltip(`<span class="cf-map-tooltip-title">${safeText(issue.title||categoryName)}</span><span class="cf-map-tooltip-meta">${safeText(categoryName)} · ${safeText(statusName)}</span>`,
      {direction:"top",offset:[0,-8],opacity:1,className:"cf-map-tooltip"});
    marker.on("mouseover",()=>marker.getElement()?.classList.add("is-hovered"));
    marker.on("mouseout",()=>marker.getElement()?.classList.remove("is-hovered"));
    if(typeof onIssueClick==="function") marker.on("click",()=>onIssueClick(issue));
    marker.addTo(layerGroup);
  });
}

export function enableLocationPicker(map, initialLatLng, onPick) {
  let pinMarker=null;
  pinMarker=L.marker(initialLatLng||ENV.DEFAULT_MAP_CENTER,{draggable:true}).addTo(map);
  const emit=latlng=>{pinMarker.setLatLng(latlng);onPick(latlng.lat,latlng.lng);};
  pinMarker.on("dragend",()=>emit(pinMarker.getLatLng()));
  map.on("click",e=>emit(e.latlng));
  return {setCoords(lat,lon){const point=L.latLng(lat,lon);pinMarker.setLatLng(point);map.flyTo(point,Math.max(map.getZoom(),15),{duration:.6});}};
}
