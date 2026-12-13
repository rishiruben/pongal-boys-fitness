/**
 * Teams: the colours the organiser can pick, and team standings built from the board's people.
 * Points are not stored per team; a team's total is the sum of its current members' totals,
 * so moving someone to another team moves their points with them.
 */

/** Team colours. `solid` is for bars and dots; `deep` is the full-screen welcome background. */
export const TEAM_COLORS = [
  { key: "cobalt", label: "Cobalt", swatch: "#2457c5" },
  { key: "tangerine", label: "Tangerine", swatch: "#e0701b" },
  { key: "raspberry", label: "Raspberry", swatch: "#c12b5e" },
  { key: "petrol", label: "Petrol", swatch: "#0f6c83" },
  { key: "violet", label: "Violet", swatch: "#6b45c9" },
  { key: "emerald", label: "Emerald", swatch: "#1f7a4d" },
  { key: "mustard", label: "Mustard", swatch: "#b7860b" },
  { key: "slate", label: "Slate", swatch: "#4b5563" },
] as const;

export type TeamColor = (typeof TEAM_COLORS)[number]["key"];

export function isTeamColor(v: unknown): v is TeamColor {
  return TEAM_COLORS.some((c) => c.key === v);
}

/** CSS class that sets --tc, --tc-ink, --tc-soft, --tc-hi, --tc-on and --tc-deep (see globals.css). */
export function teamClass(color: string): string {
  return `tc-${isTeamColor(color) ? color : "slate"}`;
}

/** First colour no team uses yet, so a new team starts distinct. */
export function nextFreeColor(used: string[]): TeamColor {
  return (TEAM_COLORS.find((c) => !used.includes(c.key)) ?? TEAM_COLORS[0]).key;
}

export interface TeamInput {
  id: string;
  name: string;
  color: string;
}

export interface MemberInput {
  id: string;
  name: string;
  teamId: string | null;
  total: number;
  today: number;
  streak: number;
}

export interface TeamStanding<M extends MemberInput = MemberInput> {
  id: string;
  name: string;
  color: string;
  total: number;
  today: number;
  /** 1-based; tied totals share a rank. */
  rank: number;
  /** Points behind the leader (0 for the leader). */
  behind: number;
  /** Highest total first. */
  members: M[];
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Team standings, best first. Teams with no members are kept (total 0) so new teams show up. */
export function teamStandings<M extends MemberInput>(teams: TeamInput[], people: M[]): TeamStanding<M>[] {
  const rows = teams.map((t) => {
    const members = people
      .filter((p) => p.teamId === t.id)
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
    return {
      id: t.id,
      name: t.name,
      color: t.color,
      total: round1(members.reduce((s, m) => s + m.total, 0)),
      today: round1(members.reduce((s, m) => s + m.today, 0)),
      rank: 0,
      behind: 0,
      members,
    };
  });
  rows.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  const top = rows[0]?.total ?? 0;
  let rank = 0;
  let prev = Number.NaN;
  rows.forEach((r, i) => {
    if (r.total !== prev) rank = i + 1;
    prev = r.total;
    r.rank = rank;
    r.behind = round1(top - r.total);
  });
  return rows;
}
