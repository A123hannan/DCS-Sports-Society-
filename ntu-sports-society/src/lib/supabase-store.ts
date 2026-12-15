import { createClient, SupabaseClient } from "@supabase/supabase-js";
import type { Match, Tournament, ClassPoolEntry } from "./types";
import type { PortalContentData } from "./content-store";
import type { MatchStoreData } from "./match-store";

const SUPABASE_REQUEST_TIMEOUT_MS = 2000;
const SUPABASE_UNAVAILABLE_COOLDOWN_MS = 60_000;

let supabaseClient: SupabaseClient | null = null;
let supabaseUnavailableUntil = 0;

function isNetworkOrTimeoutFailure(err: unknown): boolean {
  if (!err) return false;
  const text =
    err instanceof Error
      ? `${err.name} ${err.message} ${String((err as { cause?: unknown }).cause ?? "")}`
      : typeof err === "object"
        ? JSON.stringify(err)
        : String(err);
  return /fetch failed|ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ETIMEDOUT|AbortError|TimeoutError|timed out/i.test(
    text
  );
}

export function isSupabaseTemporarilyUnavailable(): boolean {
  return Date.now() < supabaseUnavailableUntil;
}

export function markSupabaseUnavailable(): void {
  supabaseUnavailableUntil = Date.now() + SUPABASE_UNAVAILABLE_COOLDOWN_MS;
}

export function resetSupabaseAvailability(): void {
  supabaseUnavailableUntil = 0;
}

export function createFastSupabaseFetch(timeoutMs = SUPABASE_REQUEST_TIMEOUT_MS): typeof fetch {
  return async (input, init) => {
    const controller = new AbortController();
    const parentSignal = init?.signal;
    const onParentAbort = () => controller.abort();
    if (parentSignal) {
      if (parentSignal.aborted) {
        controller.abort();
      } else {
        parentSignal.addEventListener("abort", onParentAbort, { once: true });
      }
    }

    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        markSupabaseUnavailable();
        reject(new Error(`Supabase request timed out after ${timeoutMs}ms`));
      }, timeoutMs);
    });

    const fetchPromise = globalThis
      .fetch(input, {
        ...init,
        signal: controller.signal,
      })
      .then((response) => {
        resetSupabaseAvailability();
        return response;
      })
      .catch((err) => {
        if (isNetworkOrTimeoutFailure(err)) {
          markSupabaseUnavailable();
        }
        throw err;
      });

    // Prevent unhandled rejection if timeoutPromise settles first and DNS rejects later.
    fetchPromise.catch(() => {});

    try {
      return await Promise.race([fetchPromise, timeoutPromise]);
    } finally {
      if (timer) clearTimeout(timer);
      if (parentSignal) {
        parentSignal.removeEventListener("abort", onParentAbort);
      }
    }
  };
}

export function createFastSupabaseClient(url: string, key: string): SupabaseClient {
  return createClient(url, key, {
    auth: { persistSession: false },
    global: { fetch: createFastSupabaseFetch() },
  });
}

export function getSupabaseStoreClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  if (!supabaseClient) {
    supabaseClient = createFastSupabaseClient(url, key);
  }
  return supabaseClient;
}

async function withSupabaseTimeout<T>(
  operation: PromiseLike<T>,
  timeoutMs = SUPABASE_REQUEST_TIMEOUT_MS
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      markSupabaseUnavailable();
      reject(new Error(`Supabase query timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });
  const opPromise = Promise.resolve(operation);
  opPromise.catch(() => {});
  try {
    return await Promise.race([opPromise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function checkSupabaseResultError(error: { message?: string; details?: string } | null): void {
  if (!error) {
    resetSupabaseAvailability();
    return;
  }
  if (isNetworkOrTimeoutFailure(`${error.message ?? ""} ${error.details ?? ""}`)) {
    markSupabaseUnavailable();
  }
}

// ── 1. Portal Content ──────────────────────────────────────────
export async function fetchPortalContentFromSupabase(): Promise<PortalContentData | null> {
  if (isSupabaseTemporarilyUnavailable()) return null;
  const client = getSupabaseStoreClient();
  if (!client) return null;
  try {
    const { data, error } = await withSupabaseTimeout(
      client
        .from("portal_content")
        .select("data")
        .eq("id", "active")
        .maybeSingle()
    );

    checkSupabaseResultError(error);
    if (error || !data || !data.data) return null;
    return data.data as PortalContentData;
  } catch (err) {
    if (isNetworkOrTimeoutFailure(err)) markSupabaseUnavailable();
    console.warn("Could not fetch portal_content from Supabase:", err);
    return null;
  }
}

export async function syncPortalContentToSupabase(data: PortalContentData): Promise<boolean> {
  if (isSupabaseTemporarilyUnavailable()) return false;
  const client = getSupabaseStoreClient();
  if (!client) return false;
  try {
    const { error } = await withSupabaseTimeout(
      client.from("portal_content").upsert({
        id: "active",
        data,
        updated_at: new Date().toISOString(),
      })
    );
    checkSupabaseResultError(error);
    if (error) {
      console.warn("Error syncing portal_content to Supabase:", error.message);
      return false;
    }
    return true;
  } catch (err) {
    if (isNetworkOrTimeoutFailure(err)) markSupabaseUnavailable();
    console.warn("Failed to sync portal_content to Supabase:", err);
    return false;
  }
}

// ── 2. Tournaments Store ───────────────────────────────────────
export async function fetchTournamentsFromSupabase(): Promise<Tournament[] | null> {
  if (isSupabaseTemporarilyUnavailable()) return null;
  const client = getSupabaseStoreClient();
  if (!client) return null;
  try {
    const { data, error } = await withSupabaseTimeout(
      client
        .from("tournaments_store")
        .select("data")
        .eq("id", "all")
        .maybeSingle()
    );

    checkSupabaseResultError(error);
    if (error || !data || !Array.isArray(data.data)) return null;
    return data.data as Tournament[];
  } catch (err) {
    if (isNetworkOrTimeoutFailure(err)) markSupabaseUnavailable();
    console.warn("Could not fetch tournaments from Supabase:", err);
    return null;
  }
}

export async function syncTournamentsToSupabase(tournaments: Tournament[]): Promise<boolean> {
  if (isSupabaseTemporarilyUnavailable()) return false;
  const client = getSupabaseStoreClient();
  if (!client) return false;
  try {
    const { error } = await withSupabaseTimeout(
      client.from("tournaments_store").upsert({
        id: "all",
        data: tournaments,
        updated_at: new Date().toISOString(),
      })
    );
    checkSupabaseResultError(error);
    if (error) {
      console.warn("Error syncing tournaments to Supabase:", error.message);
      return false;
    }
    return true;
  } catch (err) {
    if (isNetworkOrTimeoutFailure(err)) markSupabaseUnavailable();
    console.warn("Failed to sync tournaments to Supabase:", err);
    return false;
  }
}

// ── 3. Schedule Store ──────────────────────────────────────────
export interface StoredSchedulePayload {
  matches: Match[];
  generatedFor?: string;
}

export async function fetchScheduleFromSupabase(): Promise<StoredSchedulePayload | null> {
  if (isSupabaseTemporarilyUnavailable()) return null;
  const client = getSupabaseStoreClient();
  if (!client) return null;
  try {
    const { data, error } = await withSupabaseTimeout(
      client
        .from("schedule_store")
        .select("data, fingerprint")
        .eq("id", "active")
        .maybeSingle()
    );

    checkSupabaseResultError(error);
    if (error || !data || !data.data) return null;
    return {
      matches: Array.isArray(data.data) ? (data.data as Match[]) : ((data.data.matches as Match[]) || []),
      generatedFor: data.fingerprint || data.data.generatedFor,
    };
  } catch (err) {
    if (isNetworkOrTimeoutFailure(err)) markSupabaseUnavailable();
    console.warn("Could not fetch schedule from Supabase:", err);
    return null;
  }
}

export async function syncScheduleToSupabase(
  matches: Match[],
  generatedFor?: string
): Promise<boolean> {
  if (isSupabaseTemporarilyUnavailable()) return false;
  const client = getSupabaseStoreClient();
  if (!client) return false;
  try {
    const { error } = await withSupabaseTimeout(
      client.from("schedule_store").upsert({
        id: "active",
        data: { matches, generatedFor },
        fingerprint: generatedFor || null,
        updated_at: new Date().toISOString(),
      })
    );
    checkSupabaseResultError(error);
    if (error) {
      console.warn("Error syncing schedule to Supabase:", error.message);
      return false;
    }
    return true;
  } catch (err) {
    if (isNetworkOrTimeoutFailure(err)) markSupabaseUnavailable();
    console.warn("Failed to sync schedule to Supabase:", err);
    return false;
  }
}

// ── 4. Matches Store (Live / Results / Audits) ─────────────────
export async function fetchMatchesStoreFromSupabase(): Promise<MatchStoreData | null> {
  if (isSupabaseTemporarilyUnavailable()) return null;
  const client = getSupabaseStoreClient();
  if (!client) return null;
  try {
    const { data, error } = await withSupabaseTimeout(
      client
        .from("matches_store")
        .select("data")
        .eq("id", "active")
        .maybeSingle()
    );

    checkSupabaseResultError(error);
    if (error || !data || !data.data) return null;
    return data.data as MatchStoreData;
  } catch (err) {
    if (isNetworkOrTimeoutFailure(err)) markSupabaseUnavailable();
    console.warn("Could not fetch matches_store from Supabase:", err);
    return null;
  }
}

export async function syncMatchesStoreToSupabase(data: MatchStoreData): Promise<boolean> {
  if (isSupabaseTemporarilyUnavailable()) return false;
  const client = getSupabaseStoreClient();
  if (!client) return false;
  try {
    const { error } = await withSupabaseTimeout(
      client.from("matches_store").upsert({
        id: "active",
        data,
        updated_at: new Date().toISOString(),
      })
    );
    checkSupabaseResultError(error);
    if (error) {
      console.warn("Error syncing matches_store to Supabase:", error.message);
      return false;
    }
    return true;
  } catch (err) {
    if (isNetworkOrTimeoutFailure(err)) markSupabaseUnavailable();
    console.warn("Failed to sync matches_store to Supabase:", err);
    return false;
  }
}

// ── 5. Class Pool Store ────────────────────────────────────────
export async function fetchClassPoolFromSupabase(): Promise<ClassPoolEntry[] | null> {
  if (isSupabaseTemporarilyUnavailable()) return null;
  const client = getSupabaseStoreClient();
  if (!client) return null;
  try {
    const { data, error } = await withSupabaseTimeout(
      client
        .from("portal_content")
        .select("data")
        .eq("id", "class_pool")
        .maybeSingle()
    );

    checkSupabaseResultError(error);
    if (error || !data || !Array.isArray(data.data)) return null;
    return data.data as ClassPoolEntry[];
  } catch (err) {
    if (isNetworkOrTimeoutFailure(err)) markSupabaseUnavailable();
    console.warn("Could not fetch class_pool from Supabase:", err);
    return null;
  }
}

export async function syncClassPoolToSupabase(pool: ClassPoolEntry[]): Promise<boolean> {
  if (isSupabaseTemporarilyUnavailable()) return false;
  const client = getSupabaseStoreClient();
  if (!client) return false;
  try {
    const { error } = await withSupabaseTimeout(
      client.from("portal_content").upsert({
        id: "class_pool",
        data: pool,
        updated_at: new Date().toISOString(),
      })
    );
    checkSupabaseResultError(error);
    if (error) {
      console.warn("Error syncing class_pool to Supabase:", error.message);
      return false;
    }
    return true;
  } catch (err) {
    if (isNetworkOrTimeoutFailure(err)) markSupabaseUnavailable();
    console.warn("Failed to sync class_pool to Supabase:", err);
    return false;
  }
}
