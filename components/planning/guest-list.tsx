"use client";

import { useMemo, useState } from "react";
import { GroupEditor } from "@/components/planning/group-editor";
import { normalizeSearchText } from "@/lib/website-rsvp";

interface GuestRow {
  id: string;
  full_name: string;
  is_plus_one: boolean;
  attending: boolean | null;
  meal_choice: string | null;
  dietary_notes: string | null;
  sort_order?: number | null;
}

export interface GuestListParty {
  id: string;
  party_name: string | null;
  access_token: string;
  rsvp_status: string;
  source?: string | null;
  address_collected_at: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  notes: string | null;
  food_allergies?: string | null;
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  country: string | null;
  guests?: GuestRow[] | null;
}

interface GuestListProps {
  parties: GuestListParty[];
  origin: string;
}

function partyMatches(party: GuestListParty, needle: string) {
  if (!needle) return true;
  const haystack = normalizeSearchText(
    [
      party.party_name,
      party.contact_email,
      ...(party.guests ?? []).map((guest) => guest.full_name),
    ]
      .filter(Boolean)
      .join(" "),
  );
  return haystack.includes(needle);
}

export function GuestList({ parties, origin }: GuestListProps) {
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const needle = normalizeSearchText(query);
    return parties
      .filter((party) => partyMatches(party, needle))
      .sort((a, b) => (a.party_name ?? "").localeCompare(b.party_name ?? ""));
  }, [parties, query]);

  const totalGuests = parties.reduce(
    (count, party) => count + (party.guests?.length ?? 0),
    0,
  );

  return (
    <section>
      <div className="mb-4 space-y-2">
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search names or emails"
          aria-label="Search guests"
          className="h-11 w-full rounded-xl px-4 text-base"
        />
        <p className="px-1 text-sm text-[#8e8e8e]">
          {parties.length === 0
            ? "Groups you add will show up here."
            : query.trim()
              ? `${filtered.length} of ${parties.length} groups`
              : `${parties.length} group${parties.length === 1 ? "" : "s"} · ${totalGuests} ${totalGuests === 1 ? "person" : "people"}`}
        </p>
      </div>

      {parties.length === 0 ? null : filtered.length === 0 ? (
        <p className="px-1 text-sm text-[#8e8e8e]">
          No groups match “{query.trim()}”.
        </p>
      ) : (
        <div className="space-y-3">
          {filtered.map((party) => (
            <GroupEditor
              key={party.id}
              party={party}
              link={`${origin}/r/${party.access_token}`}
              expanded={openId === party.id}
              onToggle={() =>
                setOpenId((current) => (current === party.id ? null : party.id))
              }
            />
          ))}
        </div>
      )}
    </section>
  );
}
