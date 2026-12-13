import { initials } from "@/lib/format";

export default function Avatar({ name, me = false, large = false }: { name: string; me?: boolean; large?: boolean }) {
  return (
    <span className={`avatar${me ? " me" : ""}${large ? " lg" : ""}`} aria-hidden>
      {initials(name)}
    </span>
  );
}
