import { initials } from "@/lib/format";
import { personTone } from "@/lib/tones";

/** Someone's initials on their own colour, or on grey where there is no race to take a colour from. */
export default function Avatar({ name, index, me = false, large = false, small = false }: { name: string; index?: number; me?: boolean; large?: boolean; small?: boolean }) {
  const tone = me || index !== undefined ? ` ${personTone(index ?? 0, me)}` : "";
  return (
    <span className={`avatar${tone}${me ? " me" : ""}${large ? " lg" : ""}${small ? " sm" : ""}`} aria-hidden>
      {initials(name)}
    </span>
  );
}
