"use client";

import { useEffect, useState, type DragEvent, type ReactNode } from "react";
import {
  TABLE_SEAT_LIMIT,
  compareNames,
  isPrintableGuest,
  lastFirst,
  seatsTaken,
  type PrintGuest,
  type PrintPlan,
  type PrintTable,
} from "@/lib/print-plan";
import { cn } from "@/lib/utils";

type GuestDrag = { kind: "guests"; guestIds: string[] };
type TableDrag = { kind: "table"; tableId: string };
type DragState = GuestDrag | TableDrag;
type Picking = { guestIds: string[]; title: string };

export function SeatingBoard({
  plan,
  guests,
  seatedCount,
  onPlan,
  onPlace,
  onAddTables,
}: {
  plan: PrintPlan;
  guests: PrintGuest[];
  seatedCount: number;
  onPlan: (patch: Partial<PrintPlan>) => void;
  onPlace: (guestIds: string[], tableId: string | null) => void;
  onAddTables: (count: number) => void;
}) {
  const [drag, setDrag] = useState<DragState | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [blockedId, setBlockedId] = useState<string | null>(null);
  const [picking, setPicking] = useState<Picking | null>(null);

  const eligible = guests.filter((guest) =>
    isPrintableGuest(guest, plan.includePending),
  );
  const byId = new Map(eligible.map((guest) => [guest.id, guest]));
  const seatedIds = new Set(plan.tables.flatMap((table) => table.guestIds));
  const needle = query.trim().toLowerCase();

  const parties = groupParties(
    eligible.filter((guest) => !seatedIds.has(guest.id)),
  )
    .map((party) => ({
      ...party,
      guests: party.guests.filter((guest) => {
        if (!needle) return true;
        return `${guest.fullName} ${party.name}`.toLowerCase().includes(needle);
      }),
    }))
    .filter((party) => party.guests.length > 0);

  const unseatedCount = eligible.filter((guest) => !seatedIds.has(guest.id)).length;

  function startDrag(event: DragEvent, next: DragState) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", next.kind);
    setDrag(next);
  }

  function finishDrag() {
    setDrag(null);
    setOver(null);
  }

  function wouldExceed(tableId: string, guestIds: string[]) {
    const table = plan.tables.find((item) => item.id === tableId);
    if (!table) return false;
    const already = new Set(table.guestIds);
    const incoming = guestIds.filter((id) => !already.has(id));
    return seatsTaken([...table.guestIds, ...incoming], guests) > TABLE_SEAT_LIMIT;
  }

  function allowDrop(event: DragEvent, id: string) {
    if (!drag) return;
    const blocked = drag.kind === "guests" && id !== "pool" && wouldExceed(id, drag.guestIds);
    if (blocked) {
      event.preventDefault();
      event.dataTransfer.dropEffect = "none";
      if (over !== id) setOver(id);
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    if (over !== id) setOver(id);
  }

  function leaveDrop(event: DragEvent) {
    if (event.currentTarget.contains(event.relatedTarget as Node)) return;
    setOver(null);
  }

  function dropOnTable(event: DragEvent, tableId: string) {
    event.preventDefault();
    if (drag?.kind === "guests") {
      if (wouldExceed(tableId, drag.guestIds)) {
        setBlockedId(tableId);
        finishDrag();
        return;
      }
      setBlockedId(null);
      onPlace(drag.guestIds, tableId);
    }
    if (drag?.kind === "table") reorderTables(plan.tables, drag.tableId, tableId, onPlan);
    finishDrag();
  }

  function dropOnPool(event: DragEvent) {
    event.preventDefault();
    if (drag?.kind === "guests") {
      setBlockedId(null);
      onPlace(drag.guestIds, null);
    }
    finishDrag();
  }

  function pick(tableId: string | null) {
    if (!picking) return;
    if (tableId && wouldExceed(tableId, picking.guestIds)) return;
    setBlockedId(null);
    onPlace(picking.guestIds, tableId);
    setPicking(null);
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-[#5c5c5c]">
            {seatedCount} of {eligible.length} seated
            {plan.tables.length
              ? ` · ${plan.tables.length} ${plan.tables.length === 1 ? "table" : "tables"}`
              : ""}
          </p>
          <p className="mt-1 text-sm text-[#5c5c5c]">
            <span className="md:hidden">Tap a name to choose its table.</span>
            <span className="hidden md:inline">
              Drag a name onto a table, or click it to choose. Drag a party to move
              everyone in it.
            </span>{" "}
            Each table seats {TABLE_SEAT_LIMIT}.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onAddTables(1)}
            className="min-h-10 rounded-xl border border-[#141414] px-3 py-2 text-sm"
          >
            Add table
          </button>
          {plan.tables.length === 0 ? (
            <button
              type="button"
              onClick={() => onAddTables(8)}
              className="min-h-10 rounded-xl border border-[#141414] px-3 py-2 text-sm"
            >
              Add 8
            </button>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-start gap-2 text-sm text-[#141414]">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={plan.includePending}
            onChange={(event) => onPlan({ includePending: event.target.checked })}
          />
          Include guests who haven’t responded
        </label>
        <label className="grid w-full gap-1 text-sm text-[#5c5c5c] sm:w-auto sm:min-w-48 sm:max-w-xs sm:flex-1">
          Search
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Name or party"
            className="px-3 py-2 text-base text-[#141414] md:text-sm"
          />
        </label>
      </div>

      <div className="grid items-start gap-3 md:grid-cols-[minmax(12rem,18rem)_minmax(0,1fr)]">
        <section
          onDragOver={(event) => allowDrop(event, "pool")}
          onDragLeave={leaveDrop}
          onDrop={dropOnPool}
          className={cn(
            "flex max-h-[55dvh] min-w-0 flex-col rounded-2xl bg-[#161616] p-3 md:sticky md:top-20 md:max-h-[calc(100dvh-11rem)] md:min-h-64",
            over === "pool" && drag?.kind === "guests" && "outline outline-2 outline-[#141414]",
          )}
        >
          <header className="flex items-baseline justify-between gap-2 px-1 pb-3">
            <h2 className="text-lg leading-none">Not seated</h2>
            <p className="text-xs text-[#5c5c5c]">{unseatedCount}</p>
          </header>
          <div className="grid gap-4 overflow-auto overscroll-contain pr-1 md:min-h-40">
            {parties.map((party) => (
              <div key={party.id} className="grid gap-2">
                <div className="flex items-center justify-between gap-2">
                  <div
                    draggable
                    onDragStart={(event) => {
                      event.stopPropagation();
                      startDrag(event, {
                        kind: "guests",
                        guestIds: party.guests.map((guest) => guest.id),
                      });
                    }}
                    onDragEnd={finishDrag}
                    className="min-w-0 cursor-grab px-1 active:cursor-grabbing"
                  >
                    <p className="truncate text-sm">{party.name}</p>
                  </div>
                  {party.guests.length > 1 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setPicking({
                          guestIds: party.guests.map((guest) => guest.id),
                          title: `${party.name} (${party.guests.length})`,
                        })
                      }
                      className="min-h-9 shrink-0 px-2 text-xs text-[#5c5c5c] underline underline-offset-2"
                    >
                      Seat all
                    </button>
                  ) : null}
                </div>
                {party.guests.map((guest) => (
                  <GuestChip
                    key={guest.id}
                    guest={guest}
                    muted={guest.attending == null ? "Awaiting reply" : undefined}
                    fading={drag?.kind === "guests" && drag.guestIds.includes(guest.id)}
                    onDragStart={(event) => {
                      event.stopPropagation();
                      startDrag(event, { kind: "guests", guestIds: [guest.id] });
                    }}
                    onDragEnd={finishDrag}
                    onPick={() =>
                      setPicking({ guestIds: [guest.id], title: lastFirst(guest.fullName) })
                    }
                  />
                ))}
              </div>
            ))}
            {!parties.length ? (
              <p className="px-1 text-sm text-[#5c5c5c]">
                {needle
                  ? "Nothing matches that search."
                  : eligible.length
                    ? "Everyone on the list has a table."
                    : "No guests to seat yet. Add them on the guest list."}
              </p>
            ) : null}
          </div>
        </section>

        <div className="grid min-w-0 grid-cols-1 items-start gap-3 min-[34rem]:grid-cols-2 md:grid-cols-[repeat(auto-fill,minmax(13.5rem,1fr))]">
        {plan.tables.map((table, index) => {
          const seated = table.guestIds
            .map((id) => byId.get(id) ?? guests.find((guest) => guest.id === id))
            .filter((guest): guest is PrintGuest => Boolean(guest))
            .sort((a, b) => compareNames(a.fullName, b.fullName));
          const count = seatsTaken(table.guestIds, guests);
          const tooMany =
            blockedId === table.id ||
            (drag?.kind === "guests" && over === table.id && wouldExceed(table.id, drag.guestIds));
          const highlighted =
            over === table.id &&
            !tooMany &&
            (drag?.kind === "guests" ||
              (drag?.kind === "table" && drag.tableId !== table.id));

          return (
            <section
              key={table.id}
              onDragOver={(event) => allowDrop(event, table.id)}
              onDragLeave={leaveDrop}
              onDrop={(event) => dropOnTable(event, table.id)}
              className={cn(
                "flex min-w-0 flex-col rounded-2xl bg-[#161616] p-3 md:max-h-80 md:min-h-48",
                highlighted && "outline outline-2 outline-[#141414]",
                tooMany && "outline outline-2 outline-[#8a3a3a]",
                drag?.kind === "table" && drag.tableId === table.id && "opacity-50",
              )}
            >
              <header className="flex items-center gap-1 pb-2">
                <span
                  draggable
                  role="button"
                  aria-label={`Move table ${table.label}`}
                  onDragStart={(event) => {
                    event.stopPropagation();
                    startDrag(event, { kind: "table", tableId: table.id });
                  }}
                  onDragEnd={finishDrag}
                  className="hidden cursor-grab px-1 text-[#5c5c5c] active:cursor-grabbing md:inline"
                >
                  ↕
                </span>
                <input
                  value={table.label}
                  aria-label="Table name"
                  onChange={(event) =>
                    renameTable(plan.tables, table.id, event.target.value.slice(0, 40), onPlan)
                  }
                  className="min-w-0 flex-1 px-2 py-1.5 text-base text-[#141414] md:text-sm"
                />
                <IconButton
                  label={`Move ${table.label} earlier`}
                  disabled={index === 0}
                  onClick={() => moveTable(plan.tables, table.id, -1, onPlan)}
                  className="md:hidden"
                >
                  ↑
                </IconButton>
                <IconButton
                  label={`Move ${table.label} later`}
                  disabled={index === plan.tables.length - 1}
                  onClick={() => moveTable(plan.tables, table.id, 1, onPlan)}
                  className="md:hidden"
                >
                  ↓
                </IconButton>
                <IconButton
                  label={`Remove ${table.label}`}
                  onClick={() => removeTable(plan.tables, table.id, onPlan)}
                >
                  ×
                </IconButton>
              </header>
              <p
                className={cn(
                  "px-1 pb-3 text-xs",
                  count >= TABLE_SEAT_LIMIT || tooMany ? "text-[#141414]" : "text-[#5c5c5c]",
                )}
              >
                {count} of {TABLE_SEAT_LIMIT}
                {tooMany ? ` · a table seats ${TABLE_SEAT_LIMIT}` : ""}
              </p>
              <div className="grid grid-cols-2 content-start gap-2 min-[34rem]:grid-cols-1 md:min-h-40 md:overflow-auto md:pr-1">
                {seated.map((guest) => (
                  <GuestChip
                    key={guest.id}
                    guest={guest}
                    muted={guest.partyName}
                    fading={drag?.kind === "guests" && drag.guestIds.includes(guest.id)}
                    onDragStart={(event) =>
                      startDrag(event, { kind: "guests", guestIds: [guest.id] })
                    }
                    onDragEnd={finishDrag}
                    onPick={() =>
                      setPicking({ guestIds: [guest.id], title: lastFirst(guest.fullName) })
                    }
                  />
                ))}
                {!seated.length ? (
                  <p className="col-span-full px-1 text-sm text-[#5c5c5c]">
                    <span className="md:hidden">No one here yet.</span>
                    <span className="hidden md:inline">Drop names here.</span>
                  </p>
                ) : null}
              </div>
            </section>
          );
        })}
        </div>
      </div>

      {picking ? (
        <TablePicker
          picking={picking}
          tables={plan.tables}
          guests={guests}
          wouldExceed={wouldExceed}
          onPick={pick}
          onAddTable={() => onAddTables(1)}
          onClose={() => setPicking(null)}
        />
      ) : null}
    </div>
  );
}

function GuestChip({
  guest,
  muted,
  fading,
  onDragStart,
  onDragEnd,
  onPick,
}: {
  guest: PrintGuest;
  muted?: string;
  fading: boolean;
  onDragStart: (event: DragEvent) => void;
  onDragEnd: () => void;
  onPick: () => void;
}) {
  return (
    <div
      draggable
      role="button"
      tabIndex={0}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onClick={onPick}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onPick();
        }
      }}
      className={cn(
        "min-w-0 cursor-grab select-none border border-[#e4e4e4] bg-[#f7f7f7] px-3 py-2 active:cursor-grabbing active:bg-[#ececec]",
        fading && "opacity-40",
      )}
    >
      <p className="break-words text-sm text-[#141414]">{lastFirst(guest.fullName)}</p>
      {muted ? <p className="truncate text-xs text-[#5c5c5c]">{muted}</p> : null}
    </div>
  );
}

function IconButton({
  label,
  onClick,
  disabled,
  className,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "grid size-10 shrink-0 place-items-center text-base text-[#5c5c5c] disabled:opacity-30 md:size-8 md:text-sm",
        className,
      )}
    >
      {children}
    </button>
  );
}

function TablePicker({
  picking,
  tables,
  guests,
  wouldExceed,
  onPick,
  onAddTable,
  onClose,
}: {
  picking: Picking;
  tables: PrintTable[];
  guests: PrintGuest[];
  wouldExceed: (tableId: string, guestIds: string[]) => boolean;
  onPick: (tableId: string | null) => void;
  onAddTable: () => void;
  onClose: () => void;
}) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const anySeated = tables.some((table) =>
    picking.guestIds.some((id) => table.guestIds.includes(id)),
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 sm:items-center sm:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Choose a table for ${picking.title}`}
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[85dvh] w-full flex-col rounded-t-2xl bg-[#161616] pb-[max(env(safe-area-inset-bottom),0.75rem)] sm:max-w-sm sm:rounded-2xl sm:pb-3"
      >
        <header className="flex items-start justify-between gap-3 px-4 pb-2 pt-4">
          <div className="min-w-0">
            <p className="text-xs text-[#5c5c5c]">Choose a table for</p>
            <h2 className="mt-1 break-words text-lg leading-tight">{picking.title}</h2>
          </div>
          <IconButton label="Close" onClick={onClose}>
            ×
          </IconButton>
        </header>

        <div className="grid gap-1.5 overflow-auto overscroll-contain px-3 pb-2">
          {tables.map((table) => {
            const here = picking.guestIds.every((id) => table.guestIds.includes(id));
            const full = !here && wouldExceed(table.id, picking.guestIds);
            const count = seatsTaken(table.guestIds, guests);
            return (
              <button
                key={table.id}
                type="button"
                disabled={full || here}
                onClick={() => onPick(table.id)}
                className={cn(
                  "flex min-h-12 items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left text-sm",
                  here ? "border-[#141414]" : "border-[#e4e4e4]",
                  full && "opacity-40",
                )}
              >
                <span className="min-w-0 truncate text-[#141414]">
                  {table.label.trim() || "Untitled table"}
                </span>
                <span className="shrink-0 text-xs text-[#5c5c5c]">
                  {here ? "Seated here" : full ? "Full" : `${count} of ${TABLE_SEAT_LIMIT}`}
                </span>
              </button>
            );
          })}
          {!tables.length ? (
            <p className="px-1 py-2 text-sm text-[#5c5c5c]">No tables yet.</p>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-2 border-t border-[#e4e4e4] px-3 pt-3">
          <button
            type="button"
            onClick={onAddTable}
            className="min-h-10 rounded-xl border border-[#141414] px-3 py-2 text-sm"
          >
            Add table
          </button>
          {anySeated ? (
            <button
              type="button"
              onClick={() => onPick(null)}
              className="min-h-10 rounded-xl px-3 py-2 text-sm text-[#5c5c5c]"
            >
              Move to not seated
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function groupParties(guests: PrintGuest[]) {
  const map = new Map<string, { id: string; name: string; guests: PrintGuest[] }>();
  for (const guest of guests) {
    const current = map.get(guest.partyId) ?? {
      id: guest.partyId,
      name: guest.partyName,
      guests: [],
    };
    current.guests.push(guest);
    map.set(guest.partyId, current);
  }
  return [...map.values()]
    .map((party) => ({
      ...party,
      guests: [...party.guests].sort((a, b) => compareNames(a.fullName, b.fullName)),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function renameTable(
  tables: PrintTable[],
  id: string,
  label: string,
  onPlan: (patch: Partial<PrintPlan>) => void,
) {
  onPlan({
    tables: tables.map((table) => (table.id === id ? { ...table, label } : table)),
  });
}

function removeTable(
  tables: PrintTable[],
  id: string,
  onPlan: (patch: Partial<PrintPlan>) => void,
) {
  onPlan({ tables: tables.filter((table) => table.id !== id) });
}

function moveTable(
  tables: PrintTable[],
  id: string,
  delta: number,
  onPlan: (patch: Partial<PrintPlan>) => void,
) {
  const from = tables.findIndex((table) => table.id === id);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= tables.length) return;
  const copy = [...tables];
  const [row] = copy.splice(from, 1);
  copy.splice(to, 0, row);
  onPlan({ tables: copy });
}

function reorderTables(
  tables: PrintTable[],
  fromId: string,
  toId: string,
  onPlan: (patch: Partial<PrintPlan>) => void,
) {
  if (fromId === toId) return;
  const from = tables.findIndex((table) => table.id === fromId);
  const to = tables.findIndex((table) => table.id === toId);
  if (from < 0 || to < 0) return;
  const copy = [...tables];
  const [row] = copy.splice(from, 1);
  copy.splice(to, 0, row);
  onPlan({ tables: copy });
}
