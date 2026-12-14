/**
 * Loading screens shaped like the real pages: soft blocks that shimmer while data loads.
 * They fade in after a short pause, so a fast load never flashes a skeleton.
 */

const Bar = ({ w, h = 14, round = 8, hero = false, style }: { w: number | string; h?: number; round?: number; hero?: boolean; style?: React.CSSProperties }) => (
  <span className={hero ? "sk sk-hero" : "sk"} style={{ width: w, height: h, borderRadius: round, ...style }} />
);

const Dot = ({ size, hero = false }: { size: number; hero?: boolean }) => <Bar w={size} h={size} round={size} hero={hero} />;

function Header() {
  return (
    <header className="top">
      <Bar w="72%" h={32} round={10} />
      <Bar w="38%" h={14} style={{ marginTop: 12 }} />
      <div className="progress sk-ruler" />
    </header>
  );
}

export function BoardSkeleton() {
  return (
    <div className="skeleton" role="status" aria-label="Loading the leaderboard">
      <Header />
      <section className="card race-card">
        <div className="card-head">
          <Bar w={104} h={18} hero />
          <Bar w={76} h={12} hero />
        </div>
        {[0, 1, 2].map((i) => (
          <div className="lane" key={i}>
            <div className="lane-head">
              <Bar w={`${46 - i * 6}%`} h={14} hero />
              <Bar w={58} h={22} hero />
            </div>
            <div className="track sk-track">
              <span className="sk-runner" style={{ left: `${88 - i * 9}%` }} />
            </div>
          </div>
        ))}
      </section>
      <div className="section-head">
        <Bar w={112} h={20} />
      </div>
      <div className="team-cols fit" style={{ "--n": 2 } as React.CSSProperties}>
        {[0, 1].map((c) => (
          <section className="team-col sk-col" key={c}>
            <div className="team-col-head">
              <Bar w="70%" h={12} />
              <Bar w="55%" h={24} style={{ marginTop: 6 }} />
            </div>
            {[0, 1, 2].map((r) => (
              <div className="sk-row" key={r}>
                <Dot size={28} />
                <span className="sk-row-text">
                  <Bar w={`${78 - r * 12}%`} h={12} />
                  <Bar w="100%" h={4} round={2} />
                </span>
              </div>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}

export function ProfileSkeleton() {
  return (
    <div className="skeleton" role="status" aria-label="Loading the profile">
      <header className="page-head with-avatar">
        <Dot size={60} />
        <span style={{ display: "flex", flexDirection: "column", gap: 10, flex: 1 }}>
          <Bar w="52%" h={28} round={10} />
          <Bar w="40%" h={14} />
        </span>
      </header>
      <ul className="stat-tiles raised">
        {[0, 1, 2].map((i) => (
          <li key={i}>
            <Bar w="60%" h={24} />
            <Bar w="45%" h={10} style={{ marginTop: 8 }} />
          </li>
        ))}
      </ul>
      <section className="card">
        <div className="card-head">
          <Bar w={96} h={18} />
          <Bar w={70} h={12} />
        </div>
        <div className="week-chart" style={{ marginTop: 18 }}>
          {[40, 70, 85, 92, 48, 36, 62].map((h, i) => (
            <div className="wk" key={i}>
              <span className="wk-bar sk-wk">
                <span className="sk" style={{ height: `${h}%`, borderRadius: 4 }} />
              </span>
              <Bar w={12} h={10} />
            </div>
          ))}
        </div>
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
