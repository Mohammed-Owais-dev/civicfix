import { ROLES } from "../config/constants.js";

export function isInternalRole(role) {
  return [ROLES.STAFF, ROLES.DEPT_HEAD, ROLES.CITY_ADMIN, ROLES.ADMIN].includes(role);
}

export function canInviteRole(actorRole, targetRole) {
  if (actorRole === ROLES.ADMIN) {
    return [ROLES.CITY_ADMIN, ROLES.DEPT_HEAD, ROLES.STAFF].includes(targetRole);
  }
  if (actorRole === ROLES.CITY_ADMIN) {
    return [ROLES.DEPT_HEAD, ROLES.STAFF].includes(targetRole);
  }
  if (actorRole === ROLES.DEPT_HEAD) {
    return targetRole === ROLES.STAFF;
  }
  return false;
}

export function canAssignStaff(role) {
  return [ROLES.ADMIN, ROLES.CITY_ADMIN, ROLES.DEPT_HEAD].includes(role);
}

export function canResolveIssue(role) {
  return [ROLES.STAFF, ROLES.DEPT_HEAD, ROLES.CITY_ADMIN, ROLES.ADMIN].includes(role);
}