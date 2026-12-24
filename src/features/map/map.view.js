import { createMapInstance, plotIssuesOnMap, fitMapToIssues } from "./map.service.js";
import { ENV } from "../../config/env.js";

export function renderMapPanel(containerId, issues, onIssueClick) {
  const el=document.getElementById(containerId);
  if(!el) return null;
  const first=issues.find(i=>Number.isFinite(Number(i.latitude))&&Number.isFinite(Number(i.longitude)));
  const center=first?[Number(first.latitude),Number(first.longitude)]:ENV.DEFAULT_MAP_CENTER;
  const {map,layerGroup}=createMapInstance(containerId,center,ENV.DEFAULT_MAP_ZOOM);
  plotIssuesOnMap(layerGroup,issues,onIssueClick);
  fitMapToIssues(map,issues);
  const refresh=()=>map.invalidateSize({pan:false});
  requestAnimationFrame(refresh);
  setTimeout(refresh,250);
  window.addEventListener("resize",refresh,{passive:true});
  return {map,layerGroup};
}
