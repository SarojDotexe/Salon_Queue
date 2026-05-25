/**
 * src/lib/supabase/queue.ts
 *
 * All database operations for the salon queue.
 * Safe to import in Client Components ("use client") pages because
 * it uses the browser Supabase client.
 *
 * Tables used:
 *   customers      – one row per person (name, phone)
 *   queue_entries  – one row per visit (FK to customers + salons)
 */

import { createClient } from "./client";
import type {
  AddToQueueResult,
  NewCustomerInput,
  NewQueueEntryInput,
  QueueEntryWithCustomer,
} from "@/types";

// ─── Temporary constant until auth is wired up ────────────────────────────────
// Replace this with the real salon id from the auth session later.
const TEMP_SALON_ID = process.env.NEXT_PUBLIC_SALON_ID ?? "77cf2177-c0f4-40e1-a7b8-1bc33ae19446";

// ─────────────────────────────────────────────────────────────────────────────
// fetchQueue
// Returns all non-cancelled queue entries for the salon, ordered by position.
// Each row is joined with its customer's name and phone via the FK relationship.
// ─────────────────────────────────────────────────────────────────────────────

export async function fetchQueue(): Promise<QueueEntryWithCustomer[]> {
  const supabase = createClient();

  const { data, error } = await supabase
    .from("queue_entries")
    .select(`
      id,
      salon_id,
      customer_id,
      service,
      status,
      position,
      joined_at,
      started_at,
      completed_at,
      customers (
        name,
        phone
      )
    `)
    .eq("salon_id", TEMP_SALON_ID)
    .neq("status", "cancelled")        // hide cancelled rows from the UI
    .order("position", { ascending: true });

  if (error) {
    console.error("[fetchQueue] Supabase error:", error.message);
    throw new Error(`Failed to fetch queue: ${error.message}`);
  }

  // Supabase returns the joined table as an object, not an array,
  // because it's a many-to-one relation (many queue_entries → one customer).
  // The cast is safe — we always select customers via FK.
  return (data ?? []) as QueueEntryWithCustomer[];
}

// ─────────────────────────────────────────────────────────────────────────────
// getNextPosition
// Internal helper — reads the highest current position in the queue
// and returns +1 so new entries always go to the back.
// ─────────────────────────────────────────────────────────────────────────────

async function getNextPosition(): Promise<number> {
  const supabase = createClient();

  const { data, error } = await supabase
    .from("queue_entries")
    .select("position")
    .eq("salon_id", TEMP_SALON_ID)
    .in("status", ["waiting", "serving"])  // only count active entries
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();                        // returns null if queue is empty

  if (error) {
    console.error("[getNextPosition] Supabase error:", error.message);
    throw new Error(`Failed to get queue position: ${error.message}`);
  }

  return data ? data.position + 1 : 1;    // start at 1 if queue is empty
}

// ─────────────────────────────────────────────────────────────────────────────
// insertCustomer
// Internal helper — creates a row in the customers table.
// Returns the full created row including the generated uuid.
// ─────────────────────────────────────────────────────────────────────────────

async function insertCustomer(input: NewCustomerInput) {
  const supabase = createClient();

  const { data, error } = await supabase
    .from("customers")
    .insert({
      name: input.name.trim(),
      phone: input.phone?.trim() ?? null,
    })
    .select()
    .single();                            // we inserted exactly one row

  if (error) {
    console.error("[insertCustomer] Supabase error:", error.message);
    throw new Error(`Failed to create customer: ${error.message}`);
  }

  return data;
}

// ─────────────────────────────────────────────────────────────────────────────
// insertQueueEntry
// Internal helper — creates a row in queue_entries linked to a customer.
// ─────────────────────────────────────────────────────────────────────────────

async function insertQueueEntry(input: NewQueueEntryInput, position: number) {
  const supabase = createClient();

  const { data, error } = await supabase
    .from("queue_entries")
    .insert({
      salon_id: input.salon_id,
      customer_id: input.customer_id,
      service: input.service.trim(),
      status: "waiting",                  // always starts as waiting
      position,
      joined_at: new Date().toISOString(),
      started_at: null,
      completed_at: null,
    })
    .select()
    .single();

  if (error) {
    console.error("[insertQueueEntry] Supabase error:", error.message);
    throw new Error(`Failed to create queue entry: ${error.message}`);
  }

  return data;
}

// ─────────────────────────────────────────────────────────────────────────────
// addToQueue  ← the main function your UI calls
//
// Flow:
//   1. Calculate next queue position
//   2. Insert a new customer record
//   3. Insert a queue_entry linked to that customer
//   4. Return both rows so the UI can optimistically update
//
// Usage in a Client Component:
//   const result = await addToQueue({ name: "Priya", phone: "9876543210" }, "Hair Cut");
// ─────────────────────────────────────────────────────────────────────────────

export async function addToQueue(
  customer: NewCustomerInput,
  service: string
): Promise<AddToQueueResult> {
  // Validate inputs before hitting the DB
  if (!customer.name.trim()) throw new Error("Customer name is required.");
  if (!service.trim())       throw new Error("Service is required.");

  // Step 1 — figure out where in the queue this person goes
  const position = await getNextPosition();

  // Step 2 — create the customer record
  const newCustomer = await insertCustomer(customer);

  // Step 3 — create the linked queue entry
  const newEntry = await insertQueueEntry(
    {
      customer_id: newCustomer.id,
      service,
      salon_id: TEMP_SALON_ID,
    },
    position
  );

  return {
    customer: newCustomer,
    entry: newEntry,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// updateEntryStatus
// Utility for future "Mark Complete" / "Now Serving" buttons.
// ─────────────────────────────────────────────────────────────────────────────

export async function updateEntryStatus(
  entryId: string,
  status: "serving" | "completed" | "cancelled"
): Promise<void> {
  const supabase = createClient();

  const timestamps =
    status === "serving"
      ? { started_at: new Date().toISOString() }
      : status === "completed"
      ? { completed_at: new Date().toISOString() }
      : {};

  const { error } = await supabase
    .from("queue_entries")
    .update({ status, ...timestamps })
    .eq("id", entryId);

  if (error) {
    console.error("[updateEntryStatus] Supabase error:", error.message);
    throw new Error(`Failed to update entry status: ${error.message}`);
  }
}