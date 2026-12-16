import { listParties } from "@/app/plan/actions";
import { AddPartyForm } from "@/components/planning/add-party-form";
import { GuestList } from "@/components/planning/guest-list";
import { PlanShell } from "@/components/planning/plan-shell";

export default async function GuestsPage() {
  const parties = await listParties();
  const origin =
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ||
    "http://localhost:3000";

  return (
    <PlanShell title="Guests" active="/plan/guests">
      <AddPartyForm origin={origin} />
      <GuestList parties={parties} origin={origin} />
    </PlanShell>
  );
}
