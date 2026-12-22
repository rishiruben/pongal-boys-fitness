/**
 * Loading screens shaped like the real pages: soft blocks that shimmer while data loads.
 * They fade in after a short pause, so a fast load never flashes a skeleton.
 */

const Bar = ({ w, h = 14, round = 8, style }: { w: number | string; h?: number; round?: number; style?: React.CSSProperties }) => (
  <span className="sk" style={{ width: w, height: h, borderRadius: round, ...style }} />
);

const Dot = ({ size }: { size: number }) => <Bar w={size} h={size} round={size} />;

function Header() {
  return (
    <header className="top">
      <Bar w="72%" h={32} round={10} />
    </header>
  );
}

export function BoardSkeleton() {
  return (
    <div className="skeleton" role="status" aria-label="Loading the leaderboard">
      <Header />
      <Bar w={112} h={18} />
      <Bar w="62%" h={32} style={{ marginTop: 16 }} />
      <Bar w="100%" h={360} round={16} style={{ marginTop: 16 }} />
      {[0, 1, 2].map((i) => (
        <Bar key={i} w="100%" h={36} style={{ marginTop: 16 }} />
      ))}
    </div>
  );
}

export function ProfileSkeleton() {
  return (
    <div className="skeleton" role="status" aria-label="Loading the profile">
      <section className="card player-card">
        <div className="pc-head">
          <Dot size={60} />
          <span className="sk-row-text" style={{ flex: 1 }}>
            <Bar w="52%" h={24} />
            <Bar w="40%" h={12} />
          </span>
        </div>
        <div className="pc-score">
          <Bar w={156} h={56} round={12} />
          <Bar w={72} h={32} />
        </div>
        <Bar w="100%" h={148} round={12} />
      </section>
      <section className="card">
        <Bar w={140} h={18} />
        {[0, 1, 2].map((r) => (
          <div className="sk-row" key={r} style={{ marginTop: 16 }}>
            <Dot size={44} />
            <span className="sk-row-text">
              <Bar w={`${70 - r * 10}%`} h={14} />
              <Bar w={`${48 - r * 6}%`} h={10} />
            </span>
          </div>
        ))}
      </section>
    </div>
  );
}
