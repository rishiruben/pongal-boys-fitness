import { ICONS, KIND_ICON } from "@/lib/icons";

/** Tabler outline icon by name, drawn in currentColor. */
export default function Icon({ name, size = 20, className }: { name: string; size?: number; className?: string }) {
  const paths = ICONS[name] ?? ICONS.activity;
  return (
    <svg
      className={className ? `icon ${className}` : "icon"}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {paths.map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  );
}

/** Rounded tile with the glyph for an activity kind (run, ride, cricket...). */
export function KindIcon({ kind, small = false }: { kind: string; small?: boolean }) {
  return (
    <span className={small ? "kind-tile sm" : "kind-tile"} aria-hidden>
      <Icon name={KIND_ICON[kind] ?? "activity"} size={small ? 16 : 22} />
    </span>
  );
}
