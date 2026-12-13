"use client";

import { useState } from "react";
import { pts } from "@/lib/format";
import Avatar from "./Avatar";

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
        {sorted.map((r) => {
          const rank = mode === "week" ? r.rankWeek : r.rankTotal;
          const score = mode === "week" ? r.week : r.total;
          const isMe = r.id === meId;
          const meta = [r.today > 0 ? `+${pts(r.today)} today` : r.synced ? "No points today" : "Not synced yet"];
          if (r.streak > 1) meta.push(`${r.streak}-day streak`);
          return (
            <li key={r.id} className={`row${isMe ? " me" : ""}${rank === 1 && score > 0 ? " lead" : ""}`}>
              <span className="rank">{score > 0 ? rank : "–"}</span>
              <Avatar name={r.name} me={isMe} />
              <span className="who">
                <span className="name">
                  {r.name}
                  {isMe ? <span className="you"> (you)</span> : null}
                </span>
                <span className="meta">{meta.join(", ")}</span>
              </span>
              <span className="score">{pts(score)}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
