import { doubleLine } from "@/lib/format";

/** The mark beside someone whose points count double. Their own page says what it is called. */
export default function Twice({ name }: { name?: string | null }) {
  if (!name) return null;
  return (
    <span className="twice">
      <span aria-hidden>2×</span>
      <span className="sr-only">{doubleLine(name)}</span>
    </span>
  );
}
