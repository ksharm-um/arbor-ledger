/** The seven semantic tones shared by Badge, ProgressBar and friends. */
export type Tone = "slate" | "blue" | "teal" | "emerald" | "amber" | "rose" | "violet";

/** Maps a tone to the CSS class (globals.css) that sets --tone-bg / --tone-fg / --tone-border / --tone-solid. */
export const TONE_CLASS: Record<Tone, string> = {
  slate: "ui-tone-slate",
  blue: "ui-tone-blue",
  teal: "ui-tone-teal",
  emerald: "ui-tone-emerald",
  amber: "ui-tone-amber",
  rose: "ui-tone-rose",
  violet: "ui-tone-violet",
};
