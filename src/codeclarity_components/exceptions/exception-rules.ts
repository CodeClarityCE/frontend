import {
  isMemberRoleGreaterOrEqualTo,
  MemberRole,
} from "@/codeclarity_components/organizations/organization.entity";

import { ExceptionKind } from "./exception.entity";

/** How far ahead an accepted risk may expire; a copy of the API's exception-expiry.ts value. */
export const ACCEPTED_RISK_MAX_DAYS = 365;

/**
 * Whether a member with `role` may create, edit or revoke an exception, as
 * the API decides: an accepted risk or one for every project needs an admin.
 */
export function canManageException(
  role: MemberRole | undefined,
  exception: { kind: ExceptionKind; project_id: string | null },
): boolean {
  if (role === undefined) return false;
  const needed =
    exception.kind === ExceptionKind.AcceptedRisk ||
    exception.project_id === null
      ? MemberRole.ADMIN
      : MemberRole.USER;
  return isMemberRoleGreaterOrEqualTo(role, needed);
}
