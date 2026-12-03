import { computed, type ComputedRef, type Ref, ref } from "vue";

import { ACCEPTED_RISK_MAX_DAYS } from "../exception-rules";

/** The longest statement the API accepts. */
export const STATEMENT_MAX = 2000;

const DAY_MS = 24 * 60 * 60 * 1000;

/** The UTC date this many days from now, as a date input holds it. */
export const daysAhead = (days: number): string =>
  new Date(Date.now() + days * DAY_MS).toISOString().slice(0, 10);

/** The instant an expiry date stands for: its start in UTC, the basis the API checks. */
export const expiryInstant = (date: string): string => `${date}T00:00:00.000Z`;

/** The statement, link and expiry an exception form edits, with their errors. */
export interface ExceptionFields {
  statement: Ref<string>;
  link: Ref<string>;
  expires: Ref<string>;
  /** The earliest expiry date: tomorrow */
  earliest: ComputedRef<string>;
  /** The latest expiry date; none unless an accepted risk */
  latest: ComputedRef<string | undefined>;
  statementError: ComputedRef<string | undefined>;
  linkError: ComputedRef<string | undefined>;
  expiryError: ComputedRef<string | undefined>;
}

/** The fields an exception shares between its add and edit forms; an accepted risk must expire. */
export function useExceptionFields(
  acceptedRisk: Ref<boolean> | ComputedRef<boolean>,
): ExceptionFields {
  const statement = ref("");
  const link = ref("");
  const expires = ref("");
  const earliest = computed(() => daysAhead(1));
  const latest = computed(() =>
    acceptedRisk.value ? daysAhead(ACCEPTED_RISK_MAX_DAYS) : undefined,
  );

  const statementError = computed(() => {
    const value = statement.value.trim();
    if (!value) return "A statement is required";
    return value.length > STATEMENT_MAX
      ? `Keep the statement to ${STATEMENT_MAX} characters`
      : undefined;
  });
  const linkError = computed(() => {
    const value = link.value.trim();
    if (!value) return undefined;
    try {
      const url = new URL(value);
      return url.protocol === "http:" || url.protocol === "https:"
        ? undefined
        : "Enter an http or https link";
    } catch {
      return "Enter an http or https link";
    }
  });
  const expiryError = computed(() => {
    if (!expires.value) {
      return acceptedRisk.value
        ? "An accepted risk needs an expiry"
        : undefined;
    }
    if (expires.value < earliest.value) return "Pick a date after today";
    return latest.value && expires.value > latest.value
      ? `At most ${ACCEPTED_RISK_MAX_DAYS} days ahead for an accepted risk`
      : undefined;
  });

  return {
    statement,
    link,
    expires,
    earliest,
    latest,
    statementError,
    linkError,
    expiryError,
  };
}
