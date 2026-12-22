const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A quick squash and spring, for the thing that was just tapped. */
export function pop(el: Element) {
  if (still()) return;
  el.animate([{ transform: "scale(0.6)" }, { transform: "scale(1.3)", offset: 0.45 }, { transform: "scale(1)" }], { duration: 380, easing: "ease-out" });
}

/**
 * A ring of short ticks that flies out from an element and fades. It marks two moments only:
 * today's goal closing, and a cheer. Uses the Web Animations API because globals.css switches
 * CSS animations off after the first tab change.
 */
export function burst(from: Element, { count = 12, distance = 24, length = 9 }: { count?: number; distance?: number; length?: number } = {}) {
  if (still()) return;
  const box = from.getBoundingClientRect();
  const layer = document.createElement("div");
  layer.className = "burst";
  layer.setAttribute("aria-hidden", "true");
  layer.style.left = `${box.left + box.width / 2}px`;
  layer.style.top = `${box.top + box.height / 2}px`;
  layer.style.color = getComputedStyle(from).getPropertyValue("--burst").trim() || getComputedStyle(from).color;
  const start = Math.max(box.width, box.height) / 2;
  for (let i = 0; i < count; i++) {
    const tick = document.createElement("i");
    tick.style.height = `${length}px`;
    layer.append(tick);
    const turn = `rotate(${(360 / count) * i}deg)`;
    const reach = distance * (i % 2 ? 0.7 : 1);
    tick.animate(
      [
        { transform: `${turn} translateY(${-start}px) scaleY(0.2)`, opacity: 0 },
        { transform: `${turn} translateY(${-(start + reach * 0.6)}px) scaleY(1)`, opacity: 1, offset: 0.35 },
        { transform: `${turn} translateY(${-(start + reach)}px) scaleY(0.2)`, opacity: 0 },
      ],
      { duration: 720, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)", fill: "both" },
    );
  }
  document.body.append(layer);
  setTimeout(() => layer.remove(), 800);
}
