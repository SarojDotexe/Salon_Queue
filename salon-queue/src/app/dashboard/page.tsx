"use client";

import { useState, useEffect, useCallback } from "react";
import { fetchQueue, addToQueue, updateEntryStatus } from "@/lib/supabase/queue";
import type { QueueEntryWithCustomer } from "@/types";

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Format an ISO timestamp → "9:00 AM" */
function fmtTime(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

/**
 * Compute a human-readable duration string from two ISO timestamps.
 * e.g. "34 min"
 */
function fmtDuration(start: string | null, end: string | null): string | undefined {
  if (!start || !end) return undefined;
  const mins = Math.round((new Date(end).getTime() - new Date(start).getTime()) / 60000);
  return `${mins} min`;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const SERVICES = [
  "Hair Cut & Style",
  "Hair Colour",
  "Hair Spa",
  "Facial Treatment",
  "Manicure & Pedicure",
  "Threading",
  "Waxing",
  "Bridal Package",
];

// ─── Sub-components ───────────────────────────────────────────────────────────

function StatCard({
  label,
  value,
  icon,
  accent,
}: {
  label: string;
  value: number | string;
  icon: string;
  accent: "amber" | "teal" | "rose";
}) {
  const colors = {
    amber: "from-amber-500/20 to-amber-600/5 border-amber-500/30 text-amber-400",
    teal:  "from-teal-500/20  to-teal-600/5  border-teal-500/30  text-teal-400",
    rose:  "from-rose-500/20  to-rose-600/5  border-rose-500/30  text-rose-400",
  };
  const valColors = {
    amber: "text-amber-300",
    teal:  "text-teal-300",
    rose:  "text-rose-300",
  };

  return (
    <div className={`relative rounded-2xl border bg-gradient-to-br p-5 backdrop-blur-sm ${colors[accent]}`}>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-widest text-stone-400">
            {label}
          </p>
          <p className={`mt-2 font-display text-4xl font-bold ${valColors[accent]}`}>
            {value}
          </p>
        </div>
        <span className="text-3xl opacity-80">{icon}</span>
      </div>
    </div>
  );
}

function NowServingCard({
  entry,
  onMarkComplete,
  onNextCustomer,
  isUpdating,
}: {
  entry: QueueEntryWithCustomer;
  onMarkComplete: (id: string) => void;
  onNextCustomer: (id: string) => void;
  isUpdating: boolean;
}) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-amber-400/40 bg-gradient-to-br from-amber-950/60 to-stone-900/80 p-6 shadow-lg shadow-amber-900/20">
      {/* Pulse ring */}
      <span className="absolute right-5 top-5 flex h-3 w-3">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75" />
        <span className="relative inline-flex h-3 w-3 rounded-full bg-amber-400" />
      </span>

      <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-amber-400">
        ✦ Now Serving
      </p>

      <div className="flex items-center gap-4">
        {/* Avatar */}
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-amber-400 to-orange-500 text-xl font-bold text-stone-900 shadow-md shadow-amber-900/40">
          {entry.customers.name.charAt(0)}
        </div>
        <div className="min-w-0">
          <p className="truncate font-display text-xl font-semibold text-stone-100">
            {entry.customers.name}
          </p>
          <p className="text-sm text-amber-300/80">{entry.service}</p>
          <p className="mt-0.5 text-xs text-stone-500">
            Started at {fmtTime(entry.started_at ?? entry.joined_at)}
          </p>
        </div>
      </div>

      <div className="mt-5 flex gap-3">
        <button
          onClick={() => onMarkComplete(entry.id)}
          disabled={isUpdating}
          className="flex-1 rounded-xl bg-teal-500/20 py-3 text-sm font-semibold text-teal-300 transition hover:bg-teal-500/30 active:scale-95 border border-teal-500/30 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          ✓ Mark Complete
        </button>
        <button
          onClick={() => onNextCustomer(entry.id)}
          disabled={isUpdating}
          className="flex-1 rounded-xl bg-stone-700/60 py-3 text-sm font-semibold text-stone-300 transition hover:bg-stone-700/80 active:scale-95 border border-stone-600/40 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          ↓ Next Customer
        </button>
      </div>
    </div>
  );
}

function QueueRow({
  entry,
  index,
  onRemove,
  isUpdating,
}: {
  entry: QueueEntryWithCustomer;
  index: number;
  onRemove: (id: string) => void;
  isUpdating: boolean;
}) {
  return (
    <div className="group flex items-center gap-4 rounded-xl border border-stone-700/50 bg-stone-800/40 px-4 py-3.5 transition hover:border-stone-600/60 hover:bg-stone-800/70">
      {/* Position badge */}
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-stone-700/80 text-sm font-bold text-stone-300">
        {index + 1}
      </div>

      {/* Avatar */}
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-stone-600 to-stone-700 text-sm font-semibold text-stone-200">
        {entry.customers.name.charAt(0)}
      </div>

      {/* Info */}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-stone-200">
          {entry.customers.name}
        </p>
        <p className="truncate text-xs text-stone-500">{entry.service}</p>
      </div>

      {/* Time + action */}
      <div className="flex shrink-0 flex-col items-end gap-1.5">
        <span className="text-xs text-stone-500">{fmtTime(entry.joined_at)}</span>
        <button
          onClick={() => onRemove(entry.id)}
          disabled={isUpdating}
          className="rounded-lg bg-rose-500/15 px-2.5 py-1 text-xs font-medium text-rose-400 opacity-0 transition group-hover:opacity-100 hover:bg-rose-500/25 border border-rose-500/20 disabled:cursor-not-allowed"
        >
          Remove
        </button>
      </div>
    </div>
  );
}

function CompletedRow({ entry }: { entry: QueueEntryWithCustomer }) {
  const duration = fmtDuration(entry.started_at, entry.completed_at);
  return (
    <div className="flex items-center gap-3 rounded-xl border border-stone-700/30 bg-stone-800/20 px-4 py-3">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-500/20 text-teal-400">
        ✓
      </div>
      <div className="flex-1 min-w-0">
        <p className="truncate text-sm font-medium text-stone-300">
          {entry.customers.name}
        </p>
        <p className="truncate text-xs text-stone-600">{entry.service}</p>
      </div>
      <div className="shrink-0 text-right">
        <p className="text-xs text-stone-500">{fmtTime(entry.joined_at)}</p>
        {duration && <p className="text-xs text-teal-600">{duration}</p>}
      </div>
    </div>
  );
}

// ─── Loading Skeleton ─────────────────────────────────────────────────────────

function SkeletonRow() {
  return (
    <div className="flex items-center gap-4 rounded-xl border border-stone-700/50 bg-stone-800/40 px-4 py-3.5">
      <div className="h-8 w-8 rounded-full bg-stone-700/60 animate-pulse" />
      <div className="h-10 w-10 rounded-full bg-stone-700/60 animate-pulse" />
      <div className="flex-1 space-y-2">
        <div className="h-3 w-32 rounded bg-stone-700/60 animate-pulse" />
        <div className="h-2.5 w-20 rounded bg-stone-700/40 animate-pulse" />
      </div>
      <div className="h-3 w-12 rounded bg-stone-700/40 animate-pulse" />
    </div>
  );
}

// ─── Add Customer Panel ───────────────────────────────────────────────────────

function AddCustomerPanel({
  open,
  onClose,
  onAdd,
}: {
  open: boolean;
  onClose: () => void;
  onAdd: (name: string, phone: string, service: string) => Promise<void>;
}) {
  const [name, setName]       = useState("");
  const [service, setService] = useState("");
  const [phone, setPhone]     = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError]     = useState<string | null>(null);

  // Reset form fields every time the panel opens
  useEffect(() => {
    if (open) {
      setName("");
      setService("");
      setPhone("");
      setError(null);
    }
  }, [open]);

  async function handleSubmit() {
    setError(null);
    setSubmitting(true);
    try {
      await onAdd(name, phone, service);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!open) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40 bg-stone-950/70 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Panel */}
      <div className="fixed bottom-0 left-0 right-0 z-50 rounded-t-3xl border-t border-stone-700/60 bg-stone-900 px-6 pb-10 pt-6 shadow-2xl md:left-auto md:right-6 md:top-6 md:bottom-6 md:w-96 md:rounded-2xl md:border md:border-stone-700/60">
        {/* Handle */}
        <div className="mx-auto mb-6 h-1 w-10 rounded-full bg-stone-700 md:hidden" />

        <div className="mb-6 flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold text-stone-100">
            Add to Queue
          </h2>
          <button
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-800 text-stone-400 hover:bg-stone-700 hover:text-stone-200 transition"
          >
            ✕
          </button>
        </div>

        <div className="space-y-4">
          {/* Name */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-stone-500">
              Customer Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Priya Sharma"
              className="w-full rounded-xl border border-stone-700/60 bg-stone-800/60 px-4 py-3.5 text-sm text-stone-200 placeholder-stone-600 outline-none transition focus:border-amber-500/60 focus:ring-2 focus:ring-amber-500/20"
            />
          </div>

          {/* Phone */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-stone-500">
              Phone (optional)
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="w-full rounded-xl border border-stone-700/60 bg-stone-800/60 px-4 py-3.5 text-sm text-stone-200 placeholder-stone-600 outline-none transition focus:border-amber-500/60 focus:ring-2 focus:ring-amber-500/20"
            />
          </div>

          {/* Service */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-stone-500">
              Service
            </label>
            <select
              value={service}
              onChange={(e) => setService(e.target.value)}
              className="w-full rounded-xl border border-stone-700/60 bg-stone-800/60 px-4 py-3.5 text-sm text-stone-200 outline-none transition focus:border-amber-500/60 focus:ring-2 focus:ring-amber-500/20 appearance-none"
            >
              <option value="" disabled className="text-stone-600">
                Select a service…
              </option>
              {SERVICES.map((s) => (
                <option key={s} value={s} className="bg-stone-800">
                  {s}
                </option>
              ))}
            </select>
          </div>

          {/* Error message */}
          {error && (
            <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-400">
              ⚠ {error}
            </p>
          )}

          {/* Submit */}
          <button
            onClick={handleSubmit}
            disabled={!name || !service || submitting}
            className="mt-2 w-full rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 py-4 text-sm font-bold text-stone-900 shadow-lg shadow-amber-900/30 transition hover:from-amber-400 hover:to-orange-400 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {submitting ? "Adding…" : "Add to Queue →"}
          </button>
        </div>
      </div>
    </>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function DashboardPage() {
  const [queue, setQueue]       = useState<QueueEntryWithCustomer[]>([]);
  const [loading, setLoading]   = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [addOpen, setAddOpen]   = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);

  // ── Fetch queue from Supabase ──────────────────────────────────────────────

  const loadQueue = useCallback(async () => {
    try {
      setFetchError(null);
      const data = await fetchQueue();
      setQueue(data);
    } catch (err) {
      setFetchError(err instanceof Error ? err.message : "Failed to load queue.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  // ── Derived slices ─────────────────────────────────────────────────────────

  const serving   = queue.filter((e) => e.status === "serving");
  const waiting   = queue.filter((e) => e.status === "waiting");
  const completed = queue.filter((e) => e.status === "completed");

  // ── Add customer handler ───────────────────────────────────────────────────

  async function handleAddCustomer(name: string, phone: string, service: string) {
    await addToQueue({ name, phone: phone || undefined }, service);
    // Refresh the queue so the new entry appears immediately
    await loadQueue();
  }

  // ── Status update handlers ─────────────────────────────────────────────────

  async function handleMarkComplete(entryId: string) {
    setIsUpdating(true);
    try {
      await updateEntryStatus(entryId, "completed");
      await loadQueue();
    } finally {
      setIsUpdating(false);
    }
  }

  /**
   * "Next Customer" — cancels the current serving entry and moves the
   * first waiting customer to "serving" status.
   */
  async function handleNextCustomer(currentEntryId: string) {
    setIsUpdating(true);
    try {
      // Mark current as cancelled (skipped)
      await updateEntryStatus(currentEntryId, "cancelled");
      // Promote first waiting entry to serving
      const nextUp = waiting[0];
      if (nextUp) {
        await updateEntryStatus(nextUp.id, "serving");
      }
      await loadQueue();
    } finally {
      setIsUpdating(false);
    }
  }

  async function handleRemove(entryId: string) {
    setIsUpdating(true);
    try {
      await updateEntryStatus(entryId, "cancelled");
      await loadQueue();
    } finally {
      setIsUpdating(false);
    }
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <>
      <div className="min-h-screen bg-stone-950 text-stone-200">
        {/* ── Top nav ── */}
        <header className="sticky top-0 z-30 border-b border-stone-800/60 bg-stone-950/90 backdrop-blur-md">
          <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-amber-500">
                ✦ Salon OS
              </p>
              <h1 className="font-display text-xl text-stone-100">
                Glamour Studio
              </h1>
            </div>
            <div className="flex items-center gap-3">
              {/* Refresh indicator */}
              {isUpdating && (
                <span className="text-xs text-amber-500 animate-pulse">Updating…</span>
              )}
              {/* QR code button placeholder */}
              <button className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-700/60 bg-stone-800/60 text-stone-400 transition hover:border-amber-500/40 hover:text-amber-400">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8}>
                  <rect x="3" y="3" width="7" height="7" rx="1"/>
                  <rect x="14" y="3" width="7" height="7" rx="1"/>
                  <rect x="3" y="14" width="7" height="7" rx="1"/>
                  <rect x="14" y="14" width="3" height="3" rx="0.5"/>
                  <rect x="18" y="14" width="3" height="3" rx="0.5"/>
                  <rect x="14" y="18" width="3" height="3" rx="0.5"/>
                  <rect x="18" y="18" width="3" height="3" rx="0.5"/>
                </svg>
              </button>
              {/* Avatar */}
              <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center font-bold text-stone-900 text-sm shadow-md shadow-amber-900/30">
                G
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-2xl space-y-6 px-4 pb-32 pt-6">

          {/* ── Fetch error banner ── */}
          {fetchError && (
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-5 py-4">
              <p className="text-sm font-medium text-rose-400">⚠ {fetchError}</p>
              <button
                onClick={loadQueue}
                className="mt-2 text-xs text-rose-400/70 underline hover:text-rose-400"
              >
                Tap to retry
              </button>
            </div>
          )}

          {/* ── Stats row ── */}
          <section>
            <div className="grid grid-cols-3 gap-3">
              <StatCard
                label="Waiting"
                value={loading ? "—" : waiting.length}
                icon="⏳"
                accent="amber"
              />
              <StatCard
                label="Serving"
                value={loading ? "—" : serving.length}
                icon="💇"
                accent="teal"
              />
              <StatCard
                label="Done Today"
                value={loading ? "—" : completed.length}
                icon="✅"
                accent="rose"
              />
            </div>
          </section>

          {/* ── Loading skeletons ── */}
          {loading && (
            <section className="space-y-2">
              <SkeletonRow />
              <SkeletonRow />
              <SkeletonRow />
            </section>
          )}

          {/* ── Now Serving ── */}
          {!loading && serving.length > 0 && (
            <section>
              <NowServingCard
                entry={serving[0]}
                onMarkComplete={handleMarkComplete}
                onNextCustomer={handleNextCustomer}
                isUpdating={isUpdating}
              />
            </section>
          )}

          {/* ── Waiting Queue ── */}
          {!loading && (
            <section>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-display text-lg text-stone-200">
                  Customers Waiting
                  <span className="ml-2 rounded-full bg-amber-500/20 px-2 py-0.5 text-sm font-normal text-amber-400">
                    {waiting.length}
                  </span>
                </h2>
              </div>

              {waiting.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-stone-700/50 py-10 text-center">
                  <p className="text-3xl">🌿</p>
                  <p className="mt-2 text-sm text-stone-600">Queue is empty</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {waiting.map((entry, i) => (
                    <QueueRow
                      key={entry.id}
                      entry={entry}
                      index={i}
                      onRemove={handleRemove}
                      isUpdating={isUpdating}
                    />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* ── Completed Today ── */}
          {!loading && completed.length > 0 && (
            <section>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-display text-lg text-stone-200">
                  Completed Today
                  <span className="ml-2 rounded-full bg-teal-500/20 px-2 py-0.5 text-sm font-normal text-teal-400">
                    {completed.length}
                  </span>
                </h2>
              </div>

              <div className="space-y-2">
                {completed.map((entry) => (
                  <CompletedRow key={entry.id} entry={entry} />
                ))}
              </div>
            </section>
          )}

        </main>

        {/* ── Floating Add Button ── */}
        <div className="fixed bottom-6 left-0 right-0 z-30 flex justify-center px-4">
          <button
            onClick={() => setAddOpen(true)}
            className="flex w-full max-w-sm items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 py-4 text-base font-bold text-stone-900 shadow-xl shadow-amber-900/40 transition hover:from-amber-400 hover:to-orange-400 active:scale-[0.97]"
          >
            <span className="text-lg">+</span>
            Add Customer to Queue
          </button>
        </div>

        {/* ── Add Customer Panel ── */}
        <AddCustomerPanel
          open={addOpen}
          onClose={() => setAddOpen(false)}
          onAdd={handleAddCustomer}
        />
      </div>
    </>
  );
}