/** Line illustration recoloured by the theme: ink lines, optional accent fill layer. */
const ART = {
  hero: { w: 720, h: 642, fill: true, alt: "Friends running, cycling and walking past sugarcane and a Pongal pot" },
  sync: { w: 640, h: 469, fill: false, alt: "A phone and a watch syncing" },
} as const;

export default function Art({ name, className }: { name: keyof typeof ART; className?: string }) {
  const a = ART[name];
  return (
    <figure className={className ? `art ${className}` : "art"} role="img" aria-label={a.alt}>
      <span className="art-canvas" style={{ aspectRatio: `${a.w} / ${a.h}` }}>
        {a.fill ? <span className="art-layer fill" style={{ maskImage: `url(/art/${name}-fill.png)`, WebkitMaskImage: `url(/art/${name}-fill.png)` }} /> : null}
        <span className="art-layer line" style={{ maskImage: `url(/art/${name}-line.png)`, WebkitMaskImage: `url(/art/${name}-line.png)` }} />
      </span>
    </figure>
  );
}
