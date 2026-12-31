/** A row of blocks that fill in order: the points today needs, or one block for each day of the competition. */
export default function GoalBar({ parts, label }: { parts: number[]; label: string }) {
  return (
    <div className="goal-bar" role="img" aria-label={label} style={{ "--n": parts.length } as React.CSSProperties}>
      {parts.map((part, i) => (
        <i key={i}>
          <span style={{ "--part": part, "--i": i } as React.CSSProperties} />
        </i>
      ))}
    </div>
  );
}
