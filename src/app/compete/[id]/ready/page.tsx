import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";
import prisma from "@/lib/db";
import { currentUser } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { canManage } from "@/lib/competitions";
import { rangeLabel } from "@/lib/competition-core";
import { daysBetween } from "@/lib/time";
import { publicBaseUrl } from "@/lib/strava";
import CopyButton from "@/components/CopyButton";
import ShareButton from "@/components/ShareButton";
import Icon from "@/components/Icon";

/** Shown right after creating a competition: the code to share, then team setup. */
export default async function ReadyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await currentUser();
  if (!me) redirect("/");
  const comp = await prisma.competition.findUnique({ where: { id } });
  if (!comp) notFound();
  if (!(await canManage(comp, me.id))) redirect("/compete");
  const s = await getSettings();
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const invite = `${publicBaseUrl(origin)}/join/${s.joinCode}?c=${comp.code}`;
  const days = daysBetween(comp.startDate, comp.endDate) + 1;

  return (
    <div className="reveal ready">
      <span className="ready-check" aria-hidden>
        <Icon name="circle-check" size={34} />
      </span>
      <div>
        <h1>{comp.name} is ready</h1>
        <p className="sub" style={{ marginTop: 8 }}>
          Share this code in the group chat. Anyone in the app can join with it until {rangeLabel(comp).split(" – ")[1]}.
        </p>
      </div>

      <div className="code-tiles" aria-label={`Code ${comp.code.split("").join(" ")}`}>
        {comp.code.split("").map((d, i) => (
          <span key={i} style={{ "--i": i } as React.CSSProperties}>
            {d}
          </span>
        ))}
      </div>

      <div className="two">
        <CopyButton text={comp.code} label="Copy code" className="btn" />
        <ShareButton url={invite} text={`Join ${comp.name} on Pongal Fit. The code is ${comp.code}.`} label="Share invite" className="btn" />
      </div>

      <ul className="card facts-list">
        <li>
          <span className="sub">Dates</span>
          <span>
            {rangeLabel(comp)} · {days} {days === 1 ? "day" : "days"}
          </span>
        </li>
        <li>
          <span className="sub">Teams</span>
          <span>{comp.teamsOn ? "On · none yet" : "Off"}</span>
        </li>
      </ul>

      <div className="stack" style={{ gap: 4 }}>
        {comp.teamsOn ? (
          <Link href="/teams" className="btn primary big">
            Set up teams
          </Link>
        ) : null}
        <Link href="/" className={comp.teamsOn ? "btn ghost" : "btn primary big"}>
          {comp.teamsOn ? "Do it later" : "Go to the Board"}
        </Link>
      </div>
    </div>
  );
}
