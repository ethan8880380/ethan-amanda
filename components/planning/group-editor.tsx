"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import { Check, ChevronDown, Copy, Share2 } from "lucide-react";
import { deleteParty, savePartyGroup } from "@/app/plan/actions";
import { EditPartyDialog } from "@/components/planning/edit-party-dialog";
import { cn } from "@/lib/utils";

interface GroupGuest {
  id: string;
  full_name: string;
  is_plus_one: boolean;
  attending: boolean | null;
  dietary_notes: string | null;
  sort_order?: number | null;
}

interface GroupParty {
  id: string;
  party_name: string | null;
  contact_email: string | null;
  notes: string | null;
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  country: string | null;
  guests?: GroupGuest[] | null;
}

interface DraftGuest {
  key: string;
  id: string | null;
  name: string;
  /** The saved placeholder ("Plus one", "Guest") for an unnamed plus one, kept if the name stays blank. */
  fallbackName: string | null;
  isPlusOne: boolean;
  attending: boolean | null;
  dietaryNotes: string | null;
}

interface GroupEditorProps {
  party: GroupParty;
  link: string;
  expanded: boolean;
  onToggle: () => void;
}

const fieldClass =
  "w-full rounded-2xl border border-white/10 bg-black px-3 py-3 text-base";

// Same placeholder names the guest RSVP treats as "name not known yet".
const PLACEHOLDER_NAME = /^(plus one|guest|\+1)$/i;

function toDraft(guest: {
  id: string;
  full_name: string;
  is_plus_one: boolean;
  attending?: boolean | null;
  dietary_notes?: string | null;
}): DraftGuest {
  const placeholder =
    guest.is_plus_one && PLACEHOLDER_NAME.test(guest.full_name.trim());
  return {
    key: guest.id,
    id: guest.id,
    name: placeholder ? "" : guest.full_name,
    fallbackName: placeholder ? guest.full_name : null,
    isPlusOne: guest.is_plus_one,
    attending: guest.attending ?? null,
    dietaryNotes: guest.dietary_notes ?? null,
  };
}

function sortedGuests(party: GroupParty): DraftGuest[] {
  return [...(party.guests ?? [])]
    .sort((a, b) => {
      const order = (a.sort_order ?? 0) - (b.sort_order ?? 0);
      if (order !== 0) return order;
      if (a.is_plus_one !== b.is_plus_one) return a.is_plus_one ? 1 : -1;
      return a.full_name.localeCompare(b.full_name);
    })
    .map(toDraft);
}

/** A plus one belongs to the person right before them; otherwise no one is bringing them. */
function hasHost(guests: DraftGuest[], index: number) {
  const previous = guests[index - 1];
  return Boolean(guests[index]?.isPlusOne && previous && !previous.isPlusOne);
}

function plusOneOf(guests: DraftGuest[], index: number) {
  const next = guests[index + 1];
  return !guests[index]?.isPlusOne && next?.isPlusOne ? next : null;
}

function firstName(name: string) {
  return name.trim().split(/\s+/)[0] || "Their";
}

function memberLine(party: GroupParty) {
  const guests = sortedGuests(party);
  if (!guests.length) return "No one in this group yet";
  return guests
    .flatMap((guest, index) => {
      if (guest.isPlusOne && hasHost(guests, index)) return [];
      if (guest.isPlusOne) return [`${guest.name || "Unnamed"} (plus one)`];
      const plusOne = plusOneOf(guests, index);
      if (!plusOne) return [guest.name];
      return [`${guest.name} + ${plusOne.name || "plus one"}`];
    })
    .join(", ");
}

/** Removing someone who already replied deletes that reply on save, so ask first. */
function confirmRemoval(removing: DraftGuest[]) {
  const replied = removing.filter((guest) => guest.id && guest.attending !== null);
  if (!replied.length) return true;
  const names = replied.map((guest) => guest.name || "their plus one").join(" and ");
  return window.confirm(
    `${names} already replied. Saving will delete that reply. Remove anyway?`,
  );
}

function replyLabel(guest: DraftGuest) {
  if (guest.attending == null) return "No reply";
  return guest.attending ? "Attending" : "Declined";
}

export function GroupEditor({
  party,
  link,
  expanded,
  onToggle,
}: GroupEditorProps) {
  return (
    <article className="rounded-[1.75rem] bg-[#161616]">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="flex w-full items-start justify-between gap-4 px-4 py-4 text-left sm:px-5"
      >
        <span className="min-w-0">
          <span className="block font-medium text-2xl leading-tight">
            {party.party_name || "Untitled group"}
          </span>
          <span className="mt-1 block text-sm leading-relaxed text-[#8e8e8e]">
            {memberLine(party)}
          </span>
        </span>
        <ChevronDown
          className={cn(
            "mt-1 size-4 shrink-0 text-[#8e8e8e] transition-transform",
            expanded && "rotate-180",
          )}
          aria-hidden
        />
      </button>

      {expanded ? <GroupForm key={party.id} party={party} link={link} /> : null}
    </article>
  );
}

const noopSubscribe = () => () => {};

function LinkActions({ link, name }: { link: string; name: string }) {
  const [copied, setCopied] = useState(false);
  // False on the server, real answer in the browser, with no hydration mismatch.
  const canShare = useSyncExternalStore(
    noopSubscribe,
    () => typeof navigator.share === "function",
    () => false,
  );

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt("Copy this link:", link);
    }
  }

  async function share() {
    try {
      await navigator.share({ title: name, text: `Your link for ${name}`, url: link });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      await copy();
    }
  }

  return (
    <div className="rounded-2xl bg-black p-3">
      <p className="text-sm text-[#8e8e8e]">Their link</p>
      <p className="mt-1 break-all text-xs text-[#5c5c5c]">{link}</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={copy}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#fff] px-3 text-sm"
        >
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
          {copied ? "Copied" : "Copy"}
        </button>
        <button
          type="button"
          onClick={canShare ? share : copy}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blood px-3 text-sm text-[#fff] transition-colors md:hover:bg-blood-deep"
        >
          <Share2 className="size-4" />
          {canShare ? "Share" : "Copy link"}
        </button>
      </div>
    </div>
  );
}

function GroupForm({ party, link }: { party: GroupParty; link: string }) {
  const baseId = useId();
  const nextKey = useRef(0);
  const focusKey = useRef<string | null>(null);
  const [partyName, setPartyName] = useState(party.party_name ?? "");
  const [email, setEmail] = useState(party.contact_email ?? "");
  const [guests, setGuests] = useState<DraftGuest[]>(() => sortedGuests(party));
  const [error, setError] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    const key = focusKey.current;
    if (!key) return;
    focusKey.current = null;
    document.getElementById(`${baseId}-${key}-name`)?.focus();
  }, [guests, baseId]);

  function updateGuest(key: string, patch: Partial<DraftGuest>) {
    setGuests((current) =>
      current.map((guest) => (guest.key === key ? { ...guest, ...patch } : guest)),
    );
  }

  function newDraft(isPlusOne: boolean): DraftGuest {
    nextKey.current += 1;
    return {
      key: `new-${nextKey.current}`,
      id: null,
      name: "",
      fallbackName: null,
      isPlusOne,
      attending: null,
      dietaryNotes: null,
    };
  }

  function addPerson() {
    if (guests.length >= 10) return;
    const draft = newDraft(false);
    focusKey.current = draft.key;
    setGuests((current) => [...current, draft]);
  }

  function setBringingPlusOne(hostKey: string, bringing: boolean) {
    const index = guests.findIndex((guest) => guest.key === hostKey);
    if (index < 0) return;
    const existing = plusOneOf(guests, index);
    if (bringing) {
      if (existing || guests.length >= 10) return;
      const draft = newDraft(true);
      focusKey.current = draft.key;
      setGuests((current) => [
        ...current.slice(0, index + 1),
        draft,
        ...current.slice(index + 1),
      ]);
      return;
    }
    if (!existing || !confirmRemoval([existing])) return;
    setGuests((current) => current.filter((guest) => guest.key !== existing.key));
  }

  function removeGuest(key: string) {
    const index = guests.findIndex((guest) => guest.key === key);
    if (index < 0) return;
    const guest = guests[index];
    const plusOne = plusOneOf(guests, index);
    const removing = plusOne ? [guest, plusOne] : [guest];
    if (!confirmRemoval(removing)) return;
    const keys = new Set(removing.map((item) => item.key));
    setGuests((current) => current.filter((item) => !keys.has(item.key)));
  }

  function saveGroup() {
    setError(null);
    startTransition(async () => {
      try {
        const saved = await savePartyGroup({
          id: party.id,
          party_name: partyName,
          contact_email: email,
          guests: guests.map((guest) => ({
            id: guest.id,
            // A plus one with no name yet keeps its saved placeholder (or "Plus one"),
            // which the guest RSVP shows as an unnamed plus one.
            full_name:
              guest.name.trim() ||
              (guest.isPlusOne ? guest.fallbackName || "Plus one" : ""),
            is_plus_one: guest.isPlusOne,
          })),
        });
        setPartyName(saved.party_name);
        setEmail(saved.contact_email ?? "");
        setGuests(
          saved.guests.map((guest) => {
            const previous = guests.find((item) => item.id === guest.id);
            return toDraft({
              ...guest,
              attending: previous?.attending ?? null,
              dietary_notes: previous?.dietaryNotes ?? null,
            });
          }),
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not save group.");
      }
    });
  }

  return (
    <div className="space-y-5 border-t border-white/10 px-4 py-5 sm:px-5">
      {error ? (
        <p className="rounded-xl bg-[#fdecea] px-3 py-2 text-sm text-[#b42318]">
          {error}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm">
          Group name
          <input
            value={partyName}
            onChange={(event) => setPartyName(event.target.value)}
            className={cn("mt-1", fieldClass)}
          />
        </label>
        <label className="text-sm">
          Email <span className="text-[#8e8e8e]">(optional)</span>
          <input
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            type="email"
            inputMode="email"
            className={cn("mt-1", fieldClass)}
          />
        </label>
      </div>

      <ul className="space-y-3">
        {guests.map((guest, index) => {
          // Attached plus ones render inside their host's card.
          if (guest.isPlusOne && hasHost(guests, index)) return null;

          if (guest.isPlusOne) {
            return (
              <li key={guest.key} className="space-y-2 rounded-2xl bg-black p-3">
                <GuestNameField
                  id={`${baseId}-${guest.key}-name`}
                  label="Plus one"
                  guest={guest}
                  placeholder="Their name, if you know it"
                  onName={(name) => updateGuest(guest.key, { name })}
                />
                <p className="text-sm text-[#5c5c5c]">
                  Marked as a plus one, but no one here is bringing them.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => updateGuest(guest.key, { isPlusOne: false })}
                    className="min-h-10 rounded-xl border border-white/15 bg-[#fff] px-3 text-sm"
                  >
                    Make main guest
                  </button>
                  <RemoveButton onClick={() => removeGuest(guest.key)} />
                </div>
              </li>
            );
          }

          const personNumber =
            guests.slice(0, index + 1).filter((item) => !item.isPlusOne).length;
          const plusOne = plusOneOf(guests, index);
          return (
            <li key={guest.key} className="rounded-2xl bg-black p-3">
              <GuestNameField
                id={`${baseId}-${guest.key}-name`}
                label={`Person ${personNumber}`}
                guest={guest}
                placeholder="Full name"
                onName={(name) => updateGuest(guest.key, { name })}
              />
              <div className="mt-2 flex items-center justify-between gap-3">
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={Boolean(plusOne)}
                    disabled={!plusOne && guests.length >= 10}
                    onChange={(event) =>
                      setBringingPlusOne(guest.key, event.target.checked)
                    }
                    className="size-4"
                  />
                  Bringing a plus one
                </label>
                <RemoveButton onClick={() => removeGuest(guest.key)} />
              </div>

              {plusOne ? (
                <div className="mt-1 border-l-2 border-[#d9d9d9] pl-3">
                  <GuestNameField
                    id={`${baseId}-${plusOne.key}-name`}
                    label={`${guest.name.trim() ? `${firstName(guest.name)}'s` : "Their"} plus one`}
                    guest={plusOne}
                    placeholder="Their name, if you know it"
                    onName={(name) => updateGuest(plusOne.key, { name })}
                  />
                  {!plusOne.name.trim() ? (
                    <p className="mt-1 text-xs text-[#5c5c5c]">
                      Leave blank and they can add the name when they RSVP.
                    </p>
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>

      <button
        type="button"
        onClick={addPerson}
        disabled={guests.length >= 10}
        className="min-h-11 w-full rounded-full border border-white/15 px-3 text-sm disabled:opacity-40"
      >
        Add person
      </button>

      <div className="flex flex-col gap-2 border-t border-white/10 pt-4 sm:flex-row sm:items-center">
        <button
          type="button"
          onClick={saveGroup}
          disabled={isPending}
          className="min-h-12 rounded-full bg-white px-5 text-xs uppercase tracking-[0.18em] text-black disabled:opacity-60 sm:min-w-40"
        >
          {isPending ? "Saving…" : "Save group"}
        </button>
        <button
          type="button"
          onClick={() => setDetailsOpen(true)}
          className="min-h-11 px-3 text-xs uppercase tracking-[0.16em] text-[#8e8e8e]"
        >
          Address and notes
        </button>
        <button
          type="button"
          disabled={isPending}
          onClick={() => {
            if (
              !window.confirm(
                `Delete ${party.party_name || "this group"} and everyone in it?`,
              )
            ) {
              return;
            }
            startTransition(async () => {
              await deleteParty(party.id);
            });
          }}
          className="min-h-11 px-3 text-left text-xs uppercase tracking-[0.16em] text-[#ff453a] disabled:opacity-50 sm:ml-auto"
        >
          Delete group
        </button>
      </div>
      <LinkActions link={link} name={party.party_name || "our wedding"} />

      <EditPartyDialog
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
        showGuests={false}
        party={party}
        guests={party.guests ?? []}
      />
    </div>
  );
}

function GuestNameField({
  id,
  label,
  guest,
  placeholder,
  onName,
}: {
  id: string;
  label: string;
  guest: DraftGuest;
  placeholder: string;
  onName: (name: string) => void;
}) {
  return (
    <label className="block text-sm">
      <span className="text-[#8e8e8e]">{label}</span>
      <input
        id={id}
        value={guest.name}
        onChange={(event) => onName(event.target.value)}
        placeholder={placeholder}
        className={cn("mt-1", fieldClass)}
      />
      {guest.id ? (
        <span className="mt-1 block text-xs text-[#6a6a6a]">
          {replyLabel(guest)}
          {guest.dietaryNotes ? ` · ${guest.dietaryNotes}` : ""}
        </span>
      ) : null}
    </label>
  );
}

function RemoveButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="min-h-10 px-2 text-sm text-[#b42318]"
    >
      Remove
    </button>
  );
}
