/** How many colours people take turns with; see --p0 to --p7 in globals.css. */
const TONES = 8;

/** The class that sets a person's colour (--c) everywhere they appear. You are always the accent. */
export function personTone(index: number, me = false): string {
  return me ? "pc-me" : `pc-${index % TONES}`;
}
