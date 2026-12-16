"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { normalizeSearchText } from "@/lib/website-rsvp";

export interface ComingGuest {
  id: string;
  name: string;
  plusOne: boolean;
}

export interface ComingHousehold {
  id: string;
  name: string;
  notes: string;
  guests: ComingGuest[];
}

interface ComingBoardProps {
  households: ComingHousehold[];
  declined: number;
  waiting: number;
  meals: { label: string; count: number }[];
}

type View = "people" | "households";

function guestNames(guests: ComingGuest[]) {
  return guests
    .map((guest) => (guest.plusOne ? `${guest.name} (+1)` : guest.name))
    .join(", ");
}

export function ComingBoard({
  households,
  declined,
  waiting,
  meals,
}: ComingBoardProps) {
  const [view, setView] = useState<View>("people");
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState(false);

  const withNotes = useMemo(
    () => households.filter((household) => household.notes),
    [households],
  );

  const people = useMemo(
    () =>
      households
        .flatMap((household) =>
          household.guests.map((guest) => ({
            ...guest,
            household: household.name,
            hasNote: Boolean(household.notes),
          })),
        )
        .sort((a, b) => a.name.localeCompare(b.name)),
    [households],
  );

  const headcount = people.length;
  const plusOnes = people.filter((person) => person.plusOne).length;

  const needle = normalizeSearchText(query);
  const matches = (text: string) =>
    !needle || normalizeSearchText(text).includes(needle);

  const filteredPeople = people.filter(
    (person) => matches(person.name) || matches(person.household),
  );
  const filteredHouseholds = households.filter(
    (household) =>
      matches(household.name) ||
      household.guests.some((guest) => matches(guest.name)),
  );

  async function copyNotes() {
    const text = withNotes
      .map(
        (household) =>
          `${household.name}: ${household.notes.replace(/\s*\n\s*/g, "; ")}`,
      )
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt("Copy these notes:", text);
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-[1.75rem] bg-[#161616] p-4 sm:p-6">
        <p className="text-sm text-[#8e8e8e]">Coming</p>
        <p className="mt-1 text-5xl font-medium tracking-tight text-blood">{headcount}</p>
        <p className="mt-1 text-sm text-[#8e8e8e]">
          {headcount === 1 ? "person has" : "people have"} said yes
        </p>
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Households" value={String(households.length)} />
          <Stat label="Plus ones" value={String(plusOnes)} />
          <Stat label="Notes" value={String(withNotes.length)} />
          <Stat label="Declined" value={String(declined)} />
        </div>
        {meals.length ? (
          <p className="mt-4 text-sm">
            <span className="text-[#8e8e8e]">Meals: </span>
            {meals.map((meal) => `${meal.count} ${meal.label.toLowerCase()}`).join(" · ")}
          </p>
        ) : null}
        {waiting > 0 ? (
          <p className="mt-4 text-sm text-[#8e8e8e]">
            {waiting} {waiting === 1 ? "household hasn't" : "households haven't"}{" "}
            replied yet.{" "}
            <Link
              href="/plan/invites?stage=waiting"
              className="text-[#141414] underline"
            >
              See who
            </Link>
          </p>
        ) : null}
      </section>

      <section>
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="font-medium text-2xl">Notes to know</h2>
          {withNotes.length ? (
            <button
              type="button"
              onClick={copyNotes}
              className="inline-flex h-9 items-center rounded-full border border-white/15 px-3 text-sm"
            >
              {copied ? "Copied" : "Copy for caterer"}
            </button>
          ) : null}
        </div>
        {withNotes.length === 0 ? (
          <div className="mt-4 rounded-[1.75rem] border border-dashed border-white/15 bg-[#101010] px-5 py-8 text-center text-[#8e8e8e]">
            <p>No allergy or dietary notes yet.</p>
          </div>
        ) : (
          <div className="mt-4 overflow-hidden rounded-[1.75rem] bg-[#161616]">
            <table className="w-full table-fixed text-left text-sm">
              <thead className="bg-black text-xs text-[#8e8e8e]">
                <tr>
                  <th scope="col" className="w-[38%] px-4 py-2.5 font-normal">
                    Group
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-normal">
                    Note
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ececec]">
                {withNotes.map((household) => (
                  <tr key={household.id} className="align-top">
                    <th
                      scope="row"
                      className="break-words px-4 py-3 font-medium"
                    >
                      {household.name}
                    </th>
                    <td className="whitespace-pre-line break-words px-4 py-3">
                      {household.notes}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2 className="font-medium text-2xl">Everyone coming</h2>
        {households.length === 0 ? (
          <div className="mt-4 rounded-[1.75rem] border border-dashed border-white/15 bg-[#101010] px-5 py-8 text-center text-[#8e8e8e]">
            <p>No yeses yet.</p>
          </div>
        ) : (
          <>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search names"
                aria-label="Search names"
                className="h-10 min-w-0 flex-1 rounded-full border border-white/10 bg-black px-4 text-base"
              />
              <div className="flex gap-2">
                {(
                  [
                    { id: "people", label: "A–Z" },
                    { id: "households", label: "Households" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={view === item.id}
                    onClick={() => setView(item.id)}
                    className={`shrink-0 rounded-full px-3 py-2 text-xs uppercase tracking-[0.16em] ${
                      view === item.id
                        ? "bg-white text-black"
                        : "bg-[#161616] text-[#8e8e8e]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {view === "people" ? (
              filteredPeople.length === 0 ? (
                <NoMatches />
              ) : (
                <ul className="mt-4 divide-y divide-[#e4e4e4] rounded-[1.75rem] bg-[#161616] px-4 sm:px-5">
                  {filteredPeople.map((person) => (
                    <li
                      key={person.id}
                      className="flex items-baseline justify-between gap-3 py-3"
                    >
                      <p className="flex items-center gap-2">
                        {person.name}
                        {person.plusOne ? (
                          <span className="text-sm text-[#8e8e8e]">+1</span>
                        ) : null}
                        {person.hasNote ? (
                          <span
                            className="inline-block size-1.5 rounded-full bg-blood"
                            title="Their household left a note"
                            aria-label="Has a note"
                          />
                        ) : null}
                      </p>
                      <p className="truncate text-right text-sm text-[#8e8e8e]">
                        {person.household}
                      </p>
                    </li>
                  ))}
                </ul>
              )
            ) : filteredHouseholds.length === 0 ? (
              <NoMatches />
            ) : (
              <ul className="mt-4 space-y-3">
                {filteredHouseholds.map((household) => (
                  <li
                    key={household.id}
                    className="rounded-[1.75rem] bg-[#161616] p-4 sm:p-5"
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="font-medium text-lg">{household.name}</p>
                      <p className="shrink-0 text-xs uppercase tracking-[0.16em] text-[#8e8e8e]">
                        {household.guests.length}
                      </p>
                    </div>
                    <p className="mt-1 text-sm text-[#8e8e8e]">
                      {guestNames(household.guests)}
                    </p>
                    {household.notes ? (
                      <p className="mt-2 whitespace-pre-line text-sm">
                        <span className="text-[#8e8e8e]">Note: </span>
                        {household.notes}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>
    </div>
  );
}

function NoMatches() {
  return (
    <p className="mt-4 px-1 text-sm text-[#8e8e8e]">No one matches that search.</p>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-black px-3 py-3">
      <p className="text-sm text-[#8e8e8e]">{label}</p>
      <p className="mt-1 text-2xl font-medium tracking-tight">{value}</p>
    </div>
  );
}
