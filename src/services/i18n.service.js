import { ENV } from "../config/env.js";

const cache = new Map();
let currentLang = localStorage.getItem("civicfix_lang") || ENV.DEFAULT_LANG;

export async function loadLocale(lang = currentLang) {
  const safeLang = ["en", "te", "hi"].includes(lang) ? lang : ENV.DEFAULT_LANG;
  currentLang = safeLang;
  localStorage.setItem("civicfix_lang", safeLang);
  document.documentElement.lang = safeLang;

  if (!cache.has(safeLang)) {
    const res = await fetch(`./public/assets/locales/${safeLang}.json`);
    if (!res.ok) throw new Error(`Failed to load locale: ${safeLang}`);
    const data = await res.json();
    cache.set(safeLang, data);
  }
  return cache.get(safeLang);
}

export function getLang() {
  return currentLang;
}

export function t(key) {
  const dict = cache.get(currentLang) || cache.get("en") || {};
  return dict[key] || key;
}