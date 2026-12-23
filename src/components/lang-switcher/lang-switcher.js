import { SUPPORTED_LANGS } from "../../config/constants.js";
import { getLang } from "../../services/i18n.service.js";

export function renderLangSwitcher(onChange) {
  const current = getLang();
  const options = SUPPORTED_LANGS.map(
    (l) => `<option value="${l.code}" ${l.code === current ? "selected" : ""}>${l.native}</option>`
  ).join("");

  return `<select class="lang-select" id="global-lang-select" aria-label="Language">${options}</select>`;
}

export function bindLangSwitcher(onChange) {
  const el = document.getElementById("global-lang-select");
  el?.addEventListener("change", (e) => onChange(e.target.value));
}