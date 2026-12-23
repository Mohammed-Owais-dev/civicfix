import { createMapInstance, plotIssuesOnMap } from "./map.service.js";
import { ENV } from "../../config/env.js";

export function renderMapPanel(containerId, issues, onIssueClick) {
  const el = document.getElementById(containerId);
  if (!el) return null;

  const firstValid = issues.find((i) => typeof i.latitude === "number" && typeof i.longitude === "number");
  const center = firstValid ? [firstValid.latitude, firstValid.longitude] : ENV.DEFAULT_MAP_CENTER;

  const { map, layerGroup } = createMapInstance(containerId, center, ENV.DEFAULT_MAP_ZOOM);
  plotIssuesOnMap(layerGroup, issues, onIssueClick);

  setTimeout(() => map.invalidateSize(), 120);
  return { map, layerGroup };
}