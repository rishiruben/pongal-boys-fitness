"use client";

import { useState } from "react";
import Link from "next/link";
import { pts } from "@/lib/format";
import Avatar from "./Avatar";
import Icon from "./Icon";

export interface BoardRow {
  id: string;
  name: string;
  week: number;
  total: number;
  today: number;
  streak: number;
  rankWeek: number;
  rankTotal: number;
  synced: boolean;
}

export default function Leaderboard({ rows, meId }: { rows: BoardRow[]; meId: string }) {
  const [mode, setMode] = useState<"week" | "total">("week");
  const sorted = [...rows].sort((a, b) =>
    mode === "week" ? a.rankWeek - b.rankWeek || a.name.localeCompare(b.name) : a.rankTotal - b.rankTotal || a.name.localeCompare(b.name),
  );
  return (
    <section className="card board">
      <div className="card-head">
        <h2>Leaderboard</h2>
        <div className="seg" role="tablist" aria-label="Period">
          <button role="tab" aria-selected={mode === "week"} className={mode === "week" ? "on" : ""} onClick={() => setMode("week")}>
            This week
          </button>
          <button role="tab" aria-selected={mode === "total"} className={mode === "total" ? "on" : ""} onClick={() => setMode("total")}>
            Overall
          </button>
        </div>
      </div>
      <ol className="rows">
        {sorted.map((r, _i, all) => {
          const rank = mode === "week" ? r.rankWeek : r.rankTotal;
          const score = mode === "week" ? r.week : r.total;
          const isMe = r.id === meId;
          const top = Math.max(1, ...all.map((x) => (mode === "week" ? x.week : x.total)));
          const meta = r.today > 0 ? `+${pts(r.today)} today` : r.synced ? "No points today" : "Not synced yet";
          return (
            <li key={r.id}>
              <Link href={isMe ? "/me" : `/people/${r.id}`} className={`row${isMe ? " me" : ""}${rank === 1 && score > 0 ? " lead" : ""}`}>
                <span className="rank">{rank === 1 && score > 0 ? <Icon name="crown" size={18} /> : score > 0 ? rank : "–"}</span>
                <Avatar name={r.name} me={isMe} />
                <span className="who">
                  <span className="name">
                    {r.name}
                    {isMe ? <span className="you"> (you)</span> : null}
                  </span>
                  <span className="meter" aria-hidden>
                    <span style={{ width: `${(score / top) * 100}%` }} />
                  </span>
                  <span className="meta">
                    {meta}
                    {r.streak > 1 ? (
                      <span className="streak" title={`${r.streak}-day streak`}>
                        <Icon name="flame" size={13} />
                        {r.streak}
                      </span>
                    ) : null}
                  </span>
                </span>
                <span className="score">{pts(score)}</span>
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
