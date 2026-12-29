export const ROLES = Object.freeze({
  CITIZEN: "citizen",
  STAFF: "staff",
  DEPT_HEAD: "department_head",
  CITY_ADMIN: "city_admin",
  ADMIN: "admin",
});

export const ISSUE_STATUS = Object.freeze({
  OPEN: "open",
  VERIFIED: "verified",
  IN_PROGRESS: "in_progress",
  RESOLVED: "resolved",
  REJECTED: "rejected",
});

export const CATEGORIES = Object.freeze([
  { id: "roads", icon: "road", color: "#ef4444" },
  { id: "streetlights", icon: "lightbulb", color: "#f59e0b" },
  { id: "sanitation", icon: "trash", color: "#10b981" },
  { id: "water", icon: "droplet", color: "#0ea5e9" },
  { id: "parks", icon: "trees", color: "#22c55e" },
  { id: "traffic", icon: "traffic", color: "#8b5cf6" },
  { id: "electricity", icon: "lightbulb", color: "#eab308" },
  { id: "sewage", icon: "droplet", color: "#0284c7" },
  { id: "public_toilets", icon: "info", color: "#8b5cf6" },
  { id: "encroachment", icon: "alert", color: "#f97316" },
  { id: "stray_animals", icon: "users", color: "#16a34a" },
  { id: "pollution", icon: "alert", color: "#64748b" },
  { id: "footpaths", icon: "road", color: "#a16207" },
  { id: "flooding", icon: "droplet", color: "#2563eb" },
  { id: "public_transport", icon: "traffic", color: "#0d9488" },
  { id: "public_property", icon: "info", color: "#7c3aed" },
  { id: "drainage", icon: "droplet", color: "#0891b2" },
  { id: "public_safety", icon: "alert", color: "#dc2626" },
]);

export const SUPPORTED_LANGS = Object.freeze([
  { code: "en", label: "English", native: "English" },
  { code: "te", label: "Telugu", native: "తెలుగు" },
  { code: "hi", label: "Hindi", native: "हिन्दी" },
]);