"use client";

import { useMemo, useState, useTransition } from "react";
import {
  clearPartyRsvp,
  resetMailTracking,
  savePartyAddress,
  setSaveTheDateSent,
  updatePartyRsvp,
} from "@/app/plan/actions";

export interface InviteGuest {
  id: string;
  name: string;
  plusOne: boolean;
  attending: boolean | null;
}

export interface InviteAddress {
  line1: string | null;
  line2: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  country: string | null;
}

export interface InviteHousehold {
  id: string;
  name: string;
  email: string | null;
  notes: string;
  address: InviteAddress;
  addressCollected: boolean;
  sentAt: string | null;
  openedAt: string | null;
  openCount: number;
  status: "pending" | "attending" | "declined";
  submittedAt: string | null;
  guests: InviteGuest[];
}

export type InviteStage = "send" | "waiting" | "replied" | "all";

interface InvitesBoardProps {
  households: InviteHousehold[];
  initialStage?: InviteStage;
}

function stageOf(household: InviteHousehold): Exclude<InviteStage, "all"> {
  if (household.status !== "pending") return "replied";
  if (household.sentAt) return "waiting";
  return "send";
}

function formatDay(value: string | null) {
  if (!value) return null;
  return new Date(value).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

function formatAddress(address: InviteAddress) {
  return [
    address.line1,
    address.line2,
    [address.city, address.state, address.postalCode].filter(Boolean).join(", "),
    address.country && address.country !== "US" ? address.country : null,
  ]
    .filter(Boolean)
    .join("\n");
}

function hasAddress(household: InviteHousehold) {
  return Boolean(household.address.line1 || household.addressCollected);
}

export function InvitesBoard({
  households,
  initialStage,
}: InvitesBoardProps) {
  const counts = useMemo(() => {
    const byStage = { send: 0, waiting: 0, replied: 0 };
    let yes = 0;
    let no = 0;
    let needAddress = 0;
    for (const household of households) {
      const stage = stageOf(household);
      byStage[stage] += 1;
      if (household.status === "attending") yes += 1;
      if (household.status === "declined") no += 1;
      if (stage === "send" && !hasAddress(household)) needAddress += 1;
    }
    return { ...byStage, yes, no, needAddress, all: households.length };
  }, [households]);

  const [stage, setStage] = useState<InviteStage>(() => {
    if (initialStage) return initialStage;
    if (counts.send) return "send";
    if (counts.waiting) return "waiting";
    return "replied";
  });

  const visible = useMemo(() => {
    const rows = households.filter(
      (household) => stage === "all" || stageOf(household) === stage,
    );
    return rows.sort((a, b) => {
      if (stage === "waiting") {
        return (a.sentAt ?? "").localeCompare(b.sentAt ?? "");
      }
      if (stage === "replied") {
        return (b.submittedAt ?? "").localeCompare(a.submittedAt ?? "");
      }
      return a.name.localeCompare(b.name);
    });
  }, [households, stage]);

  const stages: { id: InviteStage; label: string; count: number }[] = [
    { id: "send", label: "To send", count: counts.send },
    { id: "waiting", label: "Waiting", count: counts.waiting },
    { id: "replied", label: "Replied", count: counts.replied },
    { id: "all", label: "All", count: counts.all },
  ];

  const sent = households.filter((household) => household.sentAt).length;

  return (
    <div className="space-y-6">
      <section className="rounded-[1.75rem] bg-[#161616] p-4 sm:p-6">
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <Stat label="Sent" value={`${sent}/${counts.all}`} />
          <Stat
            label="Replied"
            value={String(counts.replied)}
            detail={`${counts.yes} yes · ${counts.no} no`}
          />
          <Stat label="Waiting" value={String(counts.waiting)} />
        </div>
      </section>

      <div
        role="tablist"
        aria-label="Invite stage"
        className="sticky top-0 z-20 -mx-5 grid grid-cols-4 gap-1 bg-[#f3f3f3]/95 px-5 py-2 backdrop-blur md:top-12"
      >
        {stages.map((item) => {
          const active = stage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setStage(item.id)}
              className={`flex min-h-12 flex-col items-center justify-center rounded-xl text-xs ${
                active
                  ? "bg-blood text-[#fff]"
                  : "bg-[#161616] text-[#5c5c5c]"
              }`}
            >
              <span className="text-base font-medium leading-tight">
                {item.count}
              </span>
              <span className="leading-tight">{item.label}</span>
            </button>
          );
        })}
      </div>

      {stage === "send" && counts.needAddress > 0 ? (
        <p className="-mt-2 text-sm text-[#8e8e8e]">
          {counts.needAddress} still{" "}
          {counts.needAddress === 1 ? "needs" : "need"} a mailing address.
        </p>
      ) : null}

      {visible.length === 0 ? (
        <div className="rounded-[1.75rem] border border-dashed border-white/15 bg-[#101010] px-5 py-8 text-center text-[#8e8e8e]">
          <p>
            {households.length === 0
              ? "No households yet. Add them on Guests."
              : stage === "send"
                ? "Every invitation is out."
                : stage === "waiting"
                  ? "No one left to hear from."
                  : "No replies yet."}
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {visible.map((household) => (
            <HouseholdCard key={household.id} household={household} />
          ))}
        </ul>
      )}

      <ResetTracking disabled={households.length === 0} />
    </div>
  );
}

function HouseholdCard({ household }: { household: InviteHousehold }) {
  const [mode, setMode] = useState<"view" | "address" | "reply">("view");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const stage = stageOf(household);
  const address = formatAddress(household.address);
  const sentDay = formatDay(household.sentAt);
  const repliedDay = formatDay(household.submittedAt);

  function markSent(next: boolean) {
    setError(null);
    startTransition(async () => {
      try {
        await setSaveTheDateSent(household.id, next);
      } catch {
        setError("Couldn't update that. Try again.");
      }
    });
  }

  const badge =
    stage === "replied"
      ? household.status === "attending"
        ? "Yes"
        : "No"
      : stage === "waiting"
        ? `Sent ${sentDay}`
        : "Not sent";

  return (
    <li className="rounded-[1.75rem] bg-[#161616] p-4 sm:p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="min-w-0 font-medium text-xl leading-tight">
          {household.name}
        </h2>
        <p
          className={`shrink-0 text-xs uppercase tracking-[0.14em] ${
            stage === "replied" && household.status === "attending"
              ? "text-blood"
              : "text-[#8e8e8e]"
          }`}
        >
          {badge}
        </p>
      </div>

      {household.guests.length ? (
        <p className="mt-1.5 text-sm text-[#8e8e8e]">
          {household.guests
            .map((guest) => {
              const name = guest.plusOne ? `${guest.name} (+1)` : guest.name;
              if (stage !== "replied") return name;
              if (guest.attending === true) return `${name} · yes`;
              if (guest.attending === false) return `${name} · no`;
              return `${name} · no answer`;
            })
            .join(", ")}
        </p>
      ) : null}

      {mode === "address" ? (
        <AddressForm
          household={household}
          onDone={() => setMode("view")}
        />
      ) : mode === "reply" ? (
        <ReplyEditor household={household} onDone={() => setMode("view")} />
      ) : (
        <>
          {stage === "send" ? (
            <div className="mt-3">
              {address ? (
                <p className="whitespace-pre-line rounded-2xl bg-black px-3 py-2.5 text-sm">
                  {address}
                </p>
              ) : (
                <p className="text-sm text-[#8e8e8e]">No mailing address yet.</p>
              )}
            </div>
          ) : null}

          {household.notes && stage === "replied" ? (
            <p className="mt-2 whitespace-pre-line text-sm">
              <span className="text-[#8e8e8e]">Note: </span>
              {household.notes}
            </p>
          ) : null}

          {stage !== "send" ? (
            <p className="mt-2 flex flex-wrap items-center gap-x-2 text-xs text-[#8e8e8e]">
              <span>{sentDay ? `Sent ${sentDay}` : "Not marked sent"}</span>
              {repliedDay ? <span>· Replied {repliedDay}</span> : null}
            </p>
          ) : null}

          {error ? <p className="mt-2 text-sm text-[#b42318]">{error}</p> : null}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {stage === "send" ? (
              hasAddress(household) ? (
                <>
                  <PrimaryButton
                    disabled={isPending}
                    onClick={() => markSent(true)}
                  >
                    {isPending ? "Saving…" : "Mark sent"}
                  </PrimaryButton>
                  <TextButton onClick={() => setMode("address")}>
                    Edit address
                  </TextButton>
                </>
              ) : (
                <>
                  <PrimaryButton onClick={() => setMode("address")}>
                    Add address
                  </PrimaryButton>
                  <TextButton
                    disabled={isPending}
                    onClick={() => markSent(true)}
                  >
                    Mark sent anyway
                  </TextButton>
                </>
              )
            ) : (
              <>
                {household.guests.length ? (
                  <SecondaryButton onClick={() => setMode("reply")}>
                    {stage === "replied" ? "Edit reply" : "Add reply"}
                  </SecondaryButton>
                ) : null}
                {household.sentAt && stage === "waiting" ? (
                  <TextButton
                    disabled={isPending}
                    onClick={() => markSent(false)}
                  >
                    Not sent yet
                  </TextButton>
                ) : null}
                <TextButton onClick={() => setMode("address")}>
                  Address
                </TextButton>
              </>
            )}
          </div>
        </>
      )}
    </li>
  );
}


function ResetTracking({ disabled }: { disabled: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  return (
    <div className="pt-2 text-center">
      <button
        type="button"
        disabled={disabled || isPending}
        onClick={() => {
          const ok = window.confirm(
            "Mark every household as not sent? Addresses and replies stay.",
          );
          if (!ok) return;
          setError(null);
          startTransition(async () => {
            try {
              await resetMailTracking();
            } catch {
              setError("Couldn't reset. Try again.");
            }
          });
        }}
        className="min-h-11 px-3 text-sm text-[#8e8e8e] underline-offset-4 hover:underline disabled:opacity-40"
      >
        {isPending ? "Resetting…" : "Reset all sent marks"}
      </button>
      {error ? <p className="text-sm text-[#b42318]">{error}</p> : null}
    </div>
  );
}

const fieldClass =
  "mt-1 w-full rounded-2xl border border-white/10 bg-black px-3 py-3 text-base";

function AddressForm({
  household,
  onDone,
}: {
  household: InviteHousehold;
  onDone: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const address = household.address;

  function onSubmit(formData: FormData) {
    setError(null);
    startTransition(async () => {
      try {
        await savePartyAddress({
          id: household.id,
          address_line1: String(formData.get("address_line1") ?? ""),
          address_line2: String(formData.get("address_line2") ?? ""),
          city: String(formData.get("city") ?? ""),
          state: String(formData.get("state") ?? ""),
          postal_code: String(formData.get("postal_code") ?? ""),
          country: String(formData.get("country") ?? ""),
        });
        onDone();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Couldn't save the address.");
      }
    });
  }

  return (
    <form action={onSubmit} className="mt-4 grid gap-3">
      {error ? <p className="text-sm text-[#b42318]">{error}</p> : null}
      <label className="text-sm">
        Street
        <input
          name="address_line1"
          required
          autoFocus
          defaultValue={address.line1 ?? ""}
          autoComplete="address-line1"
          className={fieldClass}
        />
      </label>
      <label className="text-sm">
        Apt, suite <span className="text-[#8e8e8e]">(optional)</span>
        <input
          name="address_line2"
          defaultValue={address.line2 ?? ""}
          autoComplete="address-line2"
          className={fieldClass}
        />
      </label>
      <label className="text-sm">
        City
        <input
          name="city"
          defaultValue={address.city ?? ""}
          autoComplete="address-level2"
          className={fieldClass}
        />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm">
          State
          <input
            name="state"
            defaultValue={address.state ?? ""}
            autoComplete="address-level1"
            className={fieldClass}
          />
        </label>
        <label className="text-sm">
          ZIP
          <input
            name="postal_code"
            defaultValue={address.postalCode ?? ""}
            autoComplete="postal-code"
            inputMode="numeric"
            className={fieldClass}
          />
        </label>
      </div>
      <label className="text-sm">
        Country
        <input
          name="country"
          defaultValue={address.country ?? "US"}
          autoComplete="country"
          className={fieldClass}
        />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <SecondaryButton onClick={onDone} disabled={isPending}>
          Cancel
        </SecondaryButton>
        <PrimaryButton type="submit" disabled={isPending}>
          {isPending ? "Saving…" : "Save address"}
        </PrimaryButton>
      </div>
    </form>
  );
}

function ReplyEditor({
  household,
  onDone,
}: {
  household: InviteHousehold;
  onDone: () => void;
}) {
  const [answers, setAnswers] = useState<Record<string, "yes" | "no" | null>>(
    () =>
      Object.fromEntries(
        household.guests.map((guest) => [
          guest.id,
          guest.attending === true ? "yes" : guest.attending === false ? "no" : null,
        ]),
      ),
  );
  const [notes, setNotes] = useState(household.notes);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const hasReply =
    household.status !== "pending" ||
    household.guests.some((guest) => guest.attending !== null);
  const complete = household.guests.every((guest) => answers[guest.id]);

  function save() {
    if (!complete) {
      setError("Choose yes or no for each person.");
      return;
    }
    const guests = household.guests.flatMap((guest) => {
      const attending = answers[guest.id];
      if (attending !== "yes" && attending !== "no") return [];
      return [{ id: guest.id, attending }];
    });
    setError(null);
    startTransition(async () => {
      const result = await updatePartyRsvp({
        partyId: household.id,
        notes,
        guests,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onDone();
    });
  }

  function clearReply() {
    const ok = window.confirm(
      `Clear the reply for ${household.name}? Their notes stay.`,
    );
    if (!ok) return;
    setError(null);
    startTransition(async () => {
      const result = await clearPartyRsvp(household.id);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onDone();
    });
  }

  return (
    <div className="mt-4 space-y-3">
      <ul className="space-y-2">
        {household.guests.map((guest) => (
          <li
            key={guest.id}
            className="flex items-center justify-between gap-3"
          >
            <p className="min-w-0 text-sm">
              {guest.name}
              {guest.plusOne ? (
                <span className="text-[#8e8e8e]"> · plus one</span>
              ) : null}
            </p>
            <div className="flex shrink-0 gap-1.5">
              {(["yes", "no"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={answers[guest.id] === value}
                  onClick={() =>
                    setAnswers((current) => ({ ...current, [guest.id]: value }))
                  }
                  className={`inline-flex h-10 min-w-14 items-center justify-center rounded-xl border px-3 text-sm ${
                    answers[guest.id] === value
                      ? value === "yes"
                        ? "border-transparent bg-blood text-[#fff]"
                        : "border-transparent bg-[#141414] text-[#fafafa]"
                      : "border-white/15 text-[#5c5c5c]"
                  }`}
                >
                  {value === "yes" ? "Yes" : "No"}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
      <label className="block text-sm text-[#8e8e8e]">
        Notes
        <textarea
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          rows={2}
          maxLength={400}
          placeholder="Allergies or anything we should know"
          className={fieldClass}
        />
      </label>
      {error ? <p className="text-sm text-[#b42318]">{error}</p> : null}
      <div className="grid grid-cols-2 gap-2">
        <SecondaryButton onClick={onDone} disabled={isPending}>
          Cancel
        </SecondaryButton>
        <PrimaryButton onClick={save} disabled={isPending || !complete}>
          {isPending ? "Saving…" : "Save reply"}
        </PrimaryButton>
      </div>
      {hasReply ? (
        <TextButton onClick={clearReply} disabled={isPending}>
          Clear reply
        </TextButton>
      ) : null}
    </div>
  );
}

type ButtonProps = {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  type?: "button" | "submit";
};

function PrimaryButton({ children, onClick, disabled, type = "button" }: ButtonProps) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className="inline-flex min-h-11 items-center justify-center rounded-xl bg-blood px-4 text-sm font-medium text-[#fff] transition-colors md:hover:bg-blood-deep disabled:opacity-40"
    >
      {children}
    </button>
  );
}

function SecondaryButton({ children, onClick, disabled, type = "button" }: ButtonProps) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className="inline-flex min-h-11 items-center justify-center rounded-xl border border-white/15 px-4 text-sm disabled:opacity-40"
    >
      {children}
    </button>
  );
}

function TextButton({ children, onClick, disabled }: ButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex min-h-11 items-center px-2 text-sm text-[#5c5c5c] disabled:opacity-40"
    >
      {children}
    </button>
  );
}

function Stat({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail?: string;
}) {
  return (
    <div className="min-w-0 rounded-2xl bg-black px-3 py-3">
      <p className="text-xs text-[#8e8e8e] sm:text-sm">{label}</p>
      <p className="mt-1 text-2xl font-medium tracking-tight">{value}</p>
      {detail ? (
        <p className="mt-0.5 truncate text-xs text-[#8e8e8e]">{detail}</p>
      ) : null}
    </div>
  );
}
