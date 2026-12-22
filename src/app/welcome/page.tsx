import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/session";
import { loadBoard } from "@/lib/board";
import { teamClass } from "@/lib/teams";
import { listNames, ordinal, pts } from "@/lib/format";
import Avatar from "@/components/Avatar";
import { currentMembership } from "@/lib/competitions";
import Icon from "@/components/Icon";

/** Where teammates sit around you in the huddle (inside a 320×360 box). */
const SLOTS = [
  { left: 113, top: 0, size: 96, font: 34 },
  { left: 0, top: 84, size: 104, font: 36 },
  { left: 216, top: 96, size: 104, font: 36 },
];
const ME_SLOT = { left: 76, top: 180, size: 168, font: 58 };

export default async function WelcomePage() {
  const me = await currentUser();
  if (!me) redirect("/");
  const cur = await currentMembership(me);
  if (!cur) redirect("/");
  const b = await loadBoard({ competition: cur.competition, viewerTz: me.timezone, feedLimit: 0 });
  const team = b.teams.find((t) => t.id === cur.teamId);
  if (!team) redirect(b.teams.length ? "/team" : "/");

  const mates = team.members.filter((m) => m.id !== me.id);
  // Alone on the team: sit in the middle of the huddle instead of below empty seats.
  const meSlot = mates.length ? ME_SLOT : { ...ME_SLOT, top: 96 };
  const started = b.teams.some((t) => t.total > 0);
  const second = b.teams.find((t) => t.id !== team.id && t.rank >= team.rank);
  let sticker: { big: string; small: string };
  if (b.teams.length < 2 || !started) sticker = { big: String(team.members.length), small: team.members.length === 1 ? "member" : "strong" };
  else if (team.rank === 1) sticker = { big: "In 1st", small: second ? `by ${pts(team.total - second.total)} pts` : "place" };
  else sticker = { big: `In ${ordinal(team.rank)}`, small: `${pts(team.behind)} behind` };

  return (
    <div className={`welcome-team ${teamClass(team.color)}`} data-bars>
      <svg className="welcome-rings" viewBox="0 0 720 720" aria-hidden>
        <circle cx="360" cy="360" r="110" fill="none" stroke="rgb(255 255 255 / 0.10)" strokeWidth="1.5" />
        <circle cx="360" cy="360" r="190" fill="none" stroke="rgb(255 255 255 / 0.08)" strokeWidth="1.5" />
        <circle cx="360" cy="360" r="270" fill="none" stroke="rgb(255 255 255 / 0.07)" strokeWidth="1.5" />
        <circle cx="360" cy="360" r="350" fill="none" stroke="rgb(255 255 255 / 0.06)" strokeWidth="1.5" />
      </svg>

      <div className="welcome-inner">
        <div className="welcome-top">
          <Link href="/" className="icon-close" aria-label="Close">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden>
              <path d="M18 6l-12 12M6 6l12 12" />
            </svg>
          </Link>
          <p>{b.competition.name}</p>
        </div>

        <div className="sticker" aria-hidden>
          <b>{sticker.big}</b>
          <span>{sticker.small}</span>
        </div>

        <div className="huddle-wrap">
          <div className="huddle" aria-hidden>
            {mates.slice(0, SLOTS.length).map((m, i) => {
              const s = SLOTS[i];
              return (
                <span key={m.id} className="huddle-slot" style={{ left: s.left, top: s.top, width: s.size, height: s.size, fontSize: s.font, "--i": i } as React.CSSProperties}>
                  <Avatar name={m.name} index={m.index} />
                </span>
              );
            })}
            <span
              className="huddle-slot me"
              style={{ left: meSlot.left, top: meSlot.top, width: meSlot.size, height: meSlot.size, fontSize: meSlot.font, "--i": 3 } as React.CSSProperties}
            >
              <Avatar name={me.name} />
              <span className="huddle-new">New</span>
            </span>
          </div>
        </div>

        <div className="welcome-copy">
          <h1>Welcome to {team.name}!</h1>
          <p>{mates.length ? `You're in with ${listNames(mates.map((m) => m.name))}.` : "You're the first one here. Invite a friend to join you."}</p>
        </div>

        <div className="welcome-actions">
          <span className="welcome-me">
            <Avatar name={me.name} />
            <span>{me.name}</span>
          </span>
          <Link href="/" className="welcome-go">
            Leaderboard
            <Icon name="arrow-right" size={20} />
          </Link>
        </div>
      </div>
    </div>
  );
}
