/** The major line a version belongs to, such as "5.x"; a 0.x minor is its own line, such as "0.3.x". */
export function majorLine(version: string): string {
  const [first, second] = version.replace(/^v/i, "").split(".");
  return first === "0" ? `0.${second}.x` : `${first}.x`;
}
