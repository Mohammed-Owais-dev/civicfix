import { ENV } from "../../config/env.js";
import { CATEGORIES } from "../../config/constants.js";

const STATUS_COLORS = {
  open: "#ef4444",
  verified: "#3b82f6",
  in_progress: "#f59e0b",
  resolved: "#10b981",
  rejected: "#64748b",
};

export function createMapInstance(elementId, center = ENV.DEFAULT_MAP_CENTER, zoom = ENV.DEFAULT_MAP_ZOOM) {
  const map = L.map(elementId, { zoomControl: true }).setView(center, zoom);

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap contributors",
    maxZoom: 19,
  }).addTo(map);

  const layerGroup = L.layerGroup().addTo(map);
  return { map, layerGroup };
}

export function plotIssuesOnMap(layerGroup, issues, onIssueClick) {
  if (!layerGroup) return;
  layerGroup.clearLayers();

  issues.forEach((issue) => {
    if (typeof issue.latitude !== "number" || typeof issue.longitude !== "number") return;

    const cat = CATEGORIES.find((c) => c.id === issue.category);
    const fill = STATUS_COLORS[issue.status] || "#ef4444";

    const marker = L.circleMarker([issue.latitude, issue.longitude], {
      radius: 10,
      fillColor: fill,
      color: "#ffffff",
      weight: 2.5,
      opacity: 1,
      fillOpacity: 0.92,
    });

    marker.bindTooltip(`${cat ? "" : ""}${issue.title}`, { direction: "top" });
    if (typeof onIssueClick === "function") {
      marker.on("click", () => onIssueClick(issue));
    }
    marker.addTo(layerGroup);
  });
}

export function enableLocationPicker(map, initialLatLng, onPick) {
  let pinMarker = null;
  const start = initialLatLng || ENV.DEFAULT_MAP_CENTER;

  pinMarker = L.marker(start, { draggable: true }).addTo(map);

  const emit = (latlng) => {
    pinMarker.setLatLng(latlng);
    onPick(latlng.lat, latlng.lng);
  };

  pinMarker.on("dragend", () => emit(pinMarker.getLatLng()));
  map.on("click", (e) => emit(e.latlng));

  return {
    setCoords(lat, lon) {
      const latlng = L.latLng(lat, lon);
      pinMarker.setLatLng(latlng);
      map.setView(latlng, Math.max(map.getZoom(), 15));
    },
  };
}