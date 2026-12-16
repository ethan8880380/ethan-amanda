import { listParties } from "@/app/plan/actions";
import {
  ComingBoard,
  type ComingHousehold,
} from "@/components/planning/coming-board";
import { PlanShell } from "@/components/planning/plan-shell";
import { MEAL_CHOICES } from "@/lib/guests";
import { householdNotes, isEmptyNote } from "@/lib/website-rsvp";

interface PartyGuestRow {
  id: string;
  full_name: string;
  is_plus_one: boolean;
  attending: boolean | null;
  dietary_notes?: string | null;
  meal_choice?: string | null;
  sort_order?: number | null;
}

interface PartyRow {
  id: string;
  party_name: string | null;
  food_allergies?: string | null;
  save_the_date_sent_at?: string | null;
  rsvp_status?: string | null;
  guests?: PartyGuestRow[] | null;
}

export default async function ComingPage() {
  const parties = (await listParties()) as PartyRow[];

  let declined = 0;
  let waiting = 0;
  const households: ComingHousehold[] = [];

  for (const party of parties) {
    const guests = [...(party.guests ?? [])].sort(
      (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0),
    );
    declined += guests.filter((guest) => guest.attending === false).length;

    const status = party.rsvp_status;
    if (party.save_the_date_sent_at && status !== "attending" && status !== "declined") {
      waiting += 1;
    }

    const coming = guests.filter((guest) => guest.attending === true);
    if (!coming.length) continue;

    households.push({
      id: party.id,
      name: party.party_name?.trim() || "Untitled party",
      // Drop "no" / "none" / "N/A" style answers so only real notes show.
      notes: householdNotes(
        isEmptyNote(party.food_allergies ?? "") ? "" : party.food_allergies,
        guests.map((guest) => {
          const note = guest.dietary_notes ?? "";
          return { dietaryNotes: isEmptyNote(note) ? "" : note };
        }),
      ),
      guests: coming.map((guest) => ({
        id: guest.id,
        name: guest.full_name,
        plusOne: guest.is_plus_one,
      })),
    });
  }

  households.sort((a, b) => a.name.localeCompare(b.name));

  const comingGuests = parties.flatMap((party) =>
    (party.guests ?? []).filter((guest) => guest.attending === true),
  );
  const meals = MEAL_CHOICES.map((meal) => ({
    label: meal.label,
    count: comingGuests.filter((guest) => guest.meal_choice === meal.value)
      .length,
  })).filter((meal) => meal.count > 0);

  return (
    <PlanShell title="Who's coming" active="/plan/coming">
      <ComingBoard
        households={households}
        declined={declined}
        waiting={waiting}
        meals={meals}
      />
    </PlanShell>
  );
}
