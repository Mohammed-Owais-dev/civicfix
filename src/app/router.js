import { getState, setState } from "./store.js";
import { ROLES } from "../config/constants.js";

const routes = new Map();
let linkListenerBound = false;

export function registerRoute(path, handler, allowedRoles = null) {
  routes.set(path, { handler, allowedRoles });
}

export function navigate(path, push = true) {
  const cleanPath = (path || "/").split("?")[0].split("#")[0] || "/";
  const target = routes.get(cleanPath) ? cleanPath : "/";
  const { allowedRoles } = routes.get(target);
  const { user } = getState();

  // Role-based guard: redirect unauthorized users
  if (allowedRoles && (!user || !allowedRoles.includes(user.role))) {
    const fallback = user && user.role !== ROLES.CITIZEN ? "/dashboard" : "/login";
    const safeFallback = routes.get(fallback) ? fallback : "/";
    if (push && window.location.pathname !== safeFallback) {
      history.pushState({}, "", safeFallback);
    }
    setState({ route: safeFallback });
    routes.get(safeFallback)?.handler();
    return;
  }

  if (push && window.location.pathname !== target) {
    history.pushState({}, "", target);
  }
  setState({ route: target });
  window.scrollTo({ top: 0, behavior: "smooth" });
  routes.get(target).handler();
}

export function initRouter() {
  if (!linkListenerBound) {
    document.addEventListener("click", (e) => {
      const link = e.target.closest("a[data-link]");
      if (!link) return;

      // Allow modifier keys or external targets to behave normally
      if (
        e.defaultPrevented ||
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey ||
        link.target === "_blank"
      ) {
        return;
      }

      const href = link.getAttribute("href");
      if (!href || !href.startsWith("/")) return;

      e.preventDefault();
      navigate(href);
    });

    window.addEventListener("popstate", () => {
      navigate(window.location.pathname, false);
    });

    linkListenerBound = true;
  }

  navigate(window.location.pathname, false);
}