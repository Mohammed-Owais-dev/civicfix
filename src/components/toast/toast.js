import { escapeHtml } from "../../utils/validators.js";
import { icon } from "../icons/icons.js";

export function showToast(message, type = "info", duration = 3200) {
  const root = document.getElementById("toast-root");
  if (!root) return;

  const iconMap = {
    success: "check",
    error: "alert",
    info: "info",
  };

  const el = document.createElement("div");
  el.className = "toast";
  el.innerHTML = `${icon(iconMap[type] || "info", 16)}<span>${escapeHtml(message)}</span>`;
  root.appendChild(el);

  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transform = "translateY(8px)";
    el.style.transition = "all 220ms ease";
    setTimeout(() => el.remove(), 240);
  }, duration);
}