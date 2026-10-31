import { createClient, SupabaseClient } from "@supabase/supabase-js";
import type { Match, Tournament, ClassPoolEntry } from "./types";
import type { PortalContentData } from "./content-store";
import type { MatchStoreData } from "./match-store";

let supabaseClient: SupabaseClient | null = null;

export function getSupabaseStoreClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  if (!supabaseClient) {
    supabaseClient = createClient(url, key, {
      auth: { persistSession: false },
    });
  }
  return supabaseClient;
}

// ── 1. Portal Content ──────────────────────────────────────────
export async function fetchPortalContentFromSupabase(): Promise<PortalContentData | null> {
  const client = getSupabaseStoreClient();
  if (!client) return null;
  try {
    const { data, error } = await client
      .from("portal_content")
      .select("data")
      .eq("id", "active")
      .maybeSingle();

    if (error || !data || !data.data) return null;
    return data.data as PortalContentData;
  } catch (err) {
    console.warn("Could not fetch portal_content from Supabase:", err);
    return null;
  }
}

export async function syncPortalContentToSupabase(data: PortalContentData): Promise<boolean> {
  const client = getSupabaseStoreClient();
  if (!client) return false;
  try {
    const { error } = await client.from("portal_content").upsert({
      id: "active",
      data,
      updated_at: new Date().toISOString(),
    });
    if (error) {
      console.warn("Error syncing portal_content to Supabase:", error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn("Failed to sync portal_content to Supabase:", err);
    return false;
  }
}

// ── 2. Tournaments Store ───────────────────────────────────────
export async function fetchTournamentsFromSupabase(): Promise<Tournament[] | null> {
  const client = getSupabaseStoreClient();
  if (!client) return null;
  try {
    const { data, error } = await client
      .from("tournaments_store")
      .select("data")
      .eq("id", "all")
      .maybeSingle();

    if (error || !data || !Array.isArray(data.data)) return null;
    return data.data as Tournament[];
  } catch (err) {
    console.warn("Could not fetch tournaments from Supabase:", err);
    return null;
  }
}

export async function syncTournamentsToSupabase(tournaments: Tournament[]): Promise<boolean> {
  const client = getSupabaseStoreClient();
  if (!client) return false;
  try {
    const { error } = await client.from("tournaments_store").upsert({
      id: "all",
      data: tournaments,
      updated_at: new Date().toISOString(),
    });
    if (error) {
      console.warn("Error syncing tournaments to Supabase:", error.message);
      return false;
    }
    return true;
  } catch (err) {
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
  const client = getSupabaseStoreClient();
  if (!client) return null;
  try {
    const { data, error } = await client
      .from("schedule_store")
      .select("data, fingerprint")
      .eq("id", "active")
      .maybeSingle();

    if (error || !data || !data.data) return null;
    return {
      matches: Array.isArray(data.data) ? (data.data as Match[]) : ((data.data.matches as Match[]) || []),
      generatedFor: data.fingerprint || data.data.generatedFor,
    };
  } catch (err) {
    console.warn("Could not fetch schedule from Supabase:", err);
    return null;
  }
}

export async function syncScheduleToSupabase(
  matches: Match[],
  generatedFor?: string
): Promise<boolean> {
  const client = getSupabaseStoreClient();
  if (!client) return false;
  try {
    const { error } = await client.from("schedule_store").upsert({
      id: "active",
      data: { matches, generatedFor },
      fingerprint: generatedFor || null,
      updated_at: new Date().toISOString(),
    });
    if (error) {
      console.warn("Error syncing schedule to Supabase:", error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn("Failed to sync schedule to Supabase:", err);
    return false;
  }
}

// ── 4. Matches Store (Live / Results / Audits) ─────────────────
export async function fetchMatchesStoreFromSupabase(): Promise<MatchStoreData | null> {
  const client = getSupabaseStoreClient();
  if (!client) return null;
  try {
    const { data, error } = await client
      .from("matches_store")
      .select("data")
      .eq("id", "active")
      .maybeSingle();

    if (error || !data || !data.data) return null;
    return data.data as MatchStoreData;
  } catch (err) {
    console.warn("Could not fetch matches_store from Supabase:", err);
    return null;
  }
}

export async function syncMatchesStoreToSupabase(data: MatchStoreData): Promise<boolean> {
  const client = getSupabaseStoreClient();
  if (!client) return false;
  try {
    const { error } = await client.from("matches_store").upsert({
      id: "active",
      data,
      updated_at: new Date().toISOString(),
    });
    if (error) {
      console.warn("Error syncing matches_store to Supabase:", error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn("Failed to sync matches_store to Supabase:", err);
    return false;
  }
}

// ── 5. Class Pool Store ────────────────────────────────────────
export async function fetchClassPoolFromSupabase(): Promise<ClassPoolEntry[] | null> {
  const client = getSupabaseStoreClient();
  if (!client) return null;
  try {
    const { data, error } = await client
      .from("portal_content")
      .select("data")
      .eq("id", "class_pool")
      .maybeSingle();

    if (error || !data || !Array.isArray(data.data)) return null;
    return data.data as ClassPoolEntry[];
  } catch (err) {
    console.warn("Could not fetch class_pool from Supabase:", err);
    return null;
  }
}

export async function syncClassPoolToSupabase(pool: ClassPoolEntry[]): Promise<boolean> {
  const client = getSupabaseStoreClient();
  if (!client) return false;
  try {
    const { error } = await client.from("portal_content").upsert({
      id: "class_pool",
      data: pool,
      updated_at: new Date().toISOString(),
    });
    if (error) {
      console.warn("Error syncing class_pool to Supabase:", error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn("Failed to sync class_pool to Supabase:", err);
    return false;
  }
}
