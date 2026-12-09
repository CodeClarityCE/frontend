// Elements that take typing, where a key belongs to the element.
const TYPING = "input, select, textarea, [contenteditable='true']";
// Elements with an action of their own, which a click on them takes.
const CONTROLS = `a, button, ${TYPING}`;

/** True when an event comes from an element that types, or with `controls` from any link or button too. */
export function fromInteractive(
  event: Event,
  scope: "typing" | "controls",
): boolean {
  const target = event.target as HTMLElement | null;
  return !!target?.closest(scope === "typing" ? TYPING : CONTROLS);
}
