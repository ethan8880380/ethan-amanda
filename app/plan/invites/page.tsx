import { listParties } from "@/app/plan/actions";
import {
  InvitesBoard,
  type InviteHousehold,
  type InviteStage,
} from "@/components/planning/invites-board";
import { PlanShell } from "@/components/planning/plan-shell";

interface PartyGuestRow {
  id: string;
  full_name: string;
  is_plus_one: boolean;
  attending: boolean | null;
  sort_order?: number | null;
}

interface PartyRow {
  id: string;
  party_name: string | null;
  contact_email: string | null;
  food_allergies?: string | null;
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  country: string | null;
  address_collected_at: string | null;
  save_the_date_sent_at?: string | null;
  link_opened_at?: string | null;
  link_open_count?: number | null;
  rsvp_status?: string | null;
  rsvp_submitted_at?: string | null;
  guests?: PartyGuestRow[] | null;
}

const STAGES: InviteStage[] = ["send", "waiting", "replied", "all"];

export default async function InvitesPage({
  searchParams,
}: {
  searchParams: Promise<{ stage?: string }>;
}) {
  const [parties, params] = await Promise.all([
    listParties() as Promise<PartyRow[]>,
    searchParams,
  ]);
  const initialStage = STAGES.find((stage) => stage === params.stage);

  const households: InviteHousehold[] = parties.map((party) => {
    const status = party.rsvp_status;
    return {
      id: party.id,
      name: party.party_name?.trim() || "Untitled party",
      email: party.contact_email,
      notes: party.food_allergies?.trim() ?? "",
      address: {
        line1: party.address_line1,
        line2: party.address_line2,
        city: party.city,
        state: party.state,
        postalCode: party.postal_code,
        country: party.country,
      },
      addressCollected: Boolean(party.address_collected_at),
      sentAt: party.save_the_date_sent_at ?? null,
      openedAt: party.link_opened_at ?? null,
      openCount: Number(party.link_open_count ?? 0),
      status:
        status === "attending" || status === "declined" ? status : "pending",
      submittedAt: party.rsvp_submitted_at ?? null,
      guests: [...(party.guests ?? [])]
        .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
        .map((guest) => ({
          id: guest.id,
          name: guest.full_name,
          plusOne: guest.is_plus_one,
          attending: guest.attending,
        })),
    };
  });

  return (
    <PlanShell title="Invites" active="/plan/invites">
      <InvitesBoard
        households={households}
        initialStage={initialStage}
      />
    </PlanShell>
  );
}
