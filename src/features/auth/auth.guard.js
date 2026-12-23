import { getState } from "../../app/store.js";
import { isInternalRole } from "../../utils/permissions.js";

export function requireAuth() {
  return Boolean(getState().user);
}

export function requireInternalStaff() {
  const { user } = getState();
  return Boolean(user && isInternalRole(user.role));
}