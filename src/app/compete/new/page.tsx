import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/session";
import { monthOptions } from "@/lib/competition-core";
import { localDate } from "@/lib/time";
import { NewCompetitionForm } from "@/components/CompeteForms";

export default async function NewCompetitionPage() {
  const me = await currentUser();
  if (!me) redirect("/");
  const today = localDate(new Date(), me.timezone);
  return (
    <>
      <header className="page-head">
        <Link href="/compete" className="link-btn">
          Cancel
        </Link>
        <h1 style={{ marginTop: 8 }}>New competition</h1>
      </header>
      <NewCompetitionForm months={monthOptions(today)} today={today} />
    </>
  );
}
