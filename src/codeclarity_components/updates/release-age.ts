import { APIErrors } from "@/utils/api/ApiErrors";
import { BusinessLogicError } from "@/utils/api/BaseRepository";

/** The largest minimum release age the API takes, in days. */
const MAX_DAYS = 365;

/**
 * A minimum release age field's days: null when empty, NaN when not a whole number from 0 to 365.
 * The field may hold a number, as a number input's v-model gives.
 */
export function parseReleaseAge(value: string | number | null): number | null {
  const text = String(value ?? "").trim();
  if (text === "") return null;
  const days = Number(text);
  return Number.isInteger(days) && days >= 0 && days <= MAX_DAYS ? days : NaN;
}

/** The toast for a minimum release age that could not be saved. */
export function releaseAgeSaveError(err: unknown): string {
  return err instanceof BusinessLogicError &&
    err.error_code === APIErrors.NotAuthorized
    ? "You do not have permission to change this setting"
    : "The setting could not be saved";
}
