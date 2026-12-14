/** Circular progress ring; children render in the middle. */
export default function Ring({
  value,
  max,
  size = 112,
  stroke = 10,
  label,
  children,
}: {
  value: number;
  max: number;
  size?: number;
  stroke?: number;
  label: string;
  children: React.ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, max > 0 ? value / max : 0));
  const mid = size / 2;
  return (
    <div className={`ring${p >= 1 ? " done" : ""}`} style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <circle className="ring-track" cx={mid} cy={mid} r={r} strokeWidth={stroke} fill="none" />
        {p > 0 ? (
          <circle
            className="ring-fill"
            cx={mid}
            cy={mid}
            r={r}
            strokeWidth={stroke}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - p)}
            transform={`rotate(-90 ${mid} ${mid})`}
            style={{ "--c": c } as React.CSSProperties}
          />
        ) : null}
      </svg>
      <div className="ring-label">{children}</div>
    </div>
  );
}
