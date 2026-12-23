export function formatDate(isoString, lang = "en") {
  if (!isoString) return "";
  const localeMap = { en: "en-IN", te: "te-IN", hi: "hi-IN" };
  try {
    return new Intl.DateTimeFormat(localeMap[lang] || "en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(new Date(isoString));
  } catch {
    return new Date(isoString).toLocaleDateString();
  }
}