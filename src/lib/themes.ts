/** Accent colours the organiser can pick in Settings. Neutrals stay the same in every theme. */
export const THEMES = [
  { key: "cobalt", label: "Cobalt", swatch: "#2457c5" },
  { key: "violet", label: "Violet", swatch: "#6b45c9" },
  { key: "raspberry", label: "Raspberry", swatch: "#c12b5e" },
  { key: "petrol", label: "Petrol", swatch: "#0f6c83" },
] as const;

export type ThemeKey = (typeof THEMES)[number]["key"];

export const DEFAULT_THEME: ThemeKey = "cobalt";

export function isTheme(v: unknown): v is ThemeKey {
  return THEMES.some((t) => t.key === v);
}
