/**
 * Names a section for screen readers. Normally that is its visible heading;
 * when the owner has left the heading empty in Admin → Website & legal, the
 * heading isn't rendered, so the section gets a spoken-only name instead.
 */
export function sectionLabel(headingId: string, hasHeading: boolean, fallback: string): { "aria-labelledby": string } | { "aria-label": string } {
  return hasHeading ? { "aria-labelledby": headingId } : { "aria-label": fallback };
}
