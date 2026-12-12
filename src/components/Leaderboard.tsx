"use client";

import { useState } from "react";
import { medal, pts } from "@/lib/format";

export interface BoardRow {
  id: string;
  name: string;
  emoji: string;
  week: number;
  total: number;
  today: number;
  streak: number;
  weekDays: number[];
  rankWeek: number;
  rankTotal: number;
  synced: boolean;
}

const DAY_LETTERS = ["M", "T", "W", "T", "F", "S", "S"];

export default function Leaderboard({ rows, meId, todayIndex }: { rows: BoardRow[]; meId: string; todayIndex: number }) {
  const [mode, setMode] = useState<"week" | "total">("week");
  const sorted = [...rows].sort((a, b) =>
    mode === "week" ? a.rankWeek - b.rankWeek || a.name.localeCompare(b.name) : a.rankTotal - b.rankTotal || a.name.localeCompare(b.name),
  );
  const max = Math.max(1, ...rows.flatMap((r) => r.weekDays));
  return (
    <section className="card board">
      <div className="board-head">
        <h2>Leaderboard</h2>
        <div className="seg" role="tablist" aria-label="Leaderboard period">
          <button role="tab" aria-selected={mode === "week"} className={mode === "week" ? "on" : ""} onClick={() => setMode("week")}>
            This week
          </button>
          <button role="tab" aria-selected={mode === "total"} className={mode === "total" ? "on" : ""} onClick={() => setMode("total")}>
            Overall
          </button>
        </div>
      </div>
      <ol className="rows">
        {sorted.map((r) => {
          const rank = mode === "week" ? r.rankWeek : r.rankTotal;
          const score = mode === "week" ? r.week : r.total;
          return (
            <li key={r.id} className={`row${r.id === meId ? " me" : ""}`}>
              <span className={`rank${rank <= 3 && score > 0 ? " medal" : ""}`}>{score > 0 ? medal(rank) : "–"}</span>
              <span className="avatar" aria-hidden>
                {r.emoji}
              </span>
              <span className="who">
                <span className="name">
                  {r.name}
                  {r.id === meId ? <span className="you"> (you)</span> : null}
                </span>
                <span className="sub">
                  {r.streak > 1 ? (
                    <span className="streak" title={`${r.streak}-day streak`}>
                      🔥 {r.streak} days
                    </span>
                  ) : null}
                  {r.today > 0 ? <span>+{pts(r.today)} today</span> : r.synced ? <span className="muted">nothing yet today</span> : <span className="muted">not synced yet</span>}
                </span>
              </span>
              {mode === "week" ? (
                <span className="spark" aria-hidden>
                  {r.weekDays.map((v, i) => (
                    <span key={i} className={`bar${i === todayIndex ? " today" : ""}${i > todayIndex ? " future" : ""}`} title={`${DAY_LETTERS[i]}: ${pts(v)}`}>
                      <span style={{ height: `${Math.max(v > 0 ? 12 : 4, (v / max) * 100)}%` }} />
                    </span>
                  ))}
                </span>
              ) : null}
              <span className="score">
                {pts(score)}
                <small>pts</small>
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
