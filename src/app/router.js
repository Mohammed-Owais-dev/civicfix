import { getState, setState } from "./store.js";
import { ROLES } from "../config/constants.js";

const routes = new Map();

export function registerRoute(path, handler, allowedRoles = null) {
  routes.set(path, { handler, allowedRoles });
}

export function navigate(path, push = true) {
  const target = routes.get(path) ? path : "/";
  const { allowedRoles } = routes.get(target);
  const { user } = getState();

  // Role-based guard: redirect unauthorized users
  if (allowedRoles && (!user || !allowedRoles.includes(user.role))) {
    const fallback = user && user.role !== ROLES.CITIZEN ? "/dashboard" : "/login";
    if (push) history.pushState({}, "", fallback);
    setState({ route: fallback });
    routes.get(fallback)?.handler();
    return;
  }

  if (push) history.pushState({}, "", target);
  setState({ route: target });
  window.scrollTo({ top: 0, behavior: "smooth" });
  routes.get(target).handler();
}

export function initRouter() {
  window.addEventListener("popstate", () => {
    navigate(window.location.pathname, false);
  });
  navigate(window.location.pathname, false);
}