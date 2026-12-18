import fs from "fs";
import path from "path";
import { ClassPoolEntry } from "./types";
import defaultClassesJson from "@/data/classes.json";
import { PersistenceUnavailableError } from "./content-store";
import {
  fetchClassPoolFromSupabase,
  syncClassPoolToSupabase,
} from "./supabase-store";

const POOL_PATH = path.join(process.cwd(), "src", "data", "class-pool-store.json");

let inMemoryClassPool: ClassPoolEntry[] | null = null;
let inFlightClassPoolFetch: Promise<ClassPoolEntry[]> | null = null;

function getInitialPool(): ClassPoolEntry[] {
  return (defaultClassesJson as Array<{ id: string; program: string; semester: number; section: string; name: string }>).map((c) => ({
    id: c.id,
    program: c.program,
    semester: c.semester,
    section: c.section,
    name: c.name,
    addedAt: new Date().toISOString(),
  }));
}

export function getClassPool(): ClassPoolEntry[] {
  if (inMemoryClassPool && inMemoryClassPool.length > 0) {
    return inMemoryClassPool;
  }

  try {
    if (fs.existsSync(POOL_PATH)) {
      const raw = fs.readFileSync(POOL_PATH, "utf-8");
      const data = JSON.parse(raw);
      if (Array.isArray(data) && data.length > 0) {
        inMemoryClassPool = data;
        return data;
      }
    }
  } catch (err) {
    console.error("Error reading class pool store:", err);
  }

  // Initialize with initial classes and save
  const initial = getInitialPool();
  inMemoryClassPool = initial;
  saveClassPool(initial);
  return initial;
}

export async function getClassPoolAsync(): Promise<ClassPoolEntry[]> {
  if (inMemoryClassPool && inMemoryClassPool.length > 0) {
    return inMemoryClassPool;
  }
  if (inFlightClassPoolFetch) {
    return inFlightClassPoolFetch;
  }

  inFlightClassPoolFetch = (async () => {
    try {
      // Try Supabase first
      try {
        const fromSupabase = await fetchClassPoolFromSupabase();
        if (fromSupabase && Array.isArray(fromSupabase) && fromSupabase.length > 0) {
          inMemoryClassPool = fromSupabase;
          return fromSupabase;
        }
      } catch (err) {
        console.warn("Could not load class pool from Supabase:", err);
      }

      // Fallback to local / initial seed
      const pool = getClassPool();
      inMemoryClassPool = pool;
      syncClassPoolToSupabase(pool).catch(() => {});
      return pool;
    } finally {
      inFlightClassPoolFetch = null;
    }
  })();

  return inFlightClassPoolFetch;
}

export function saveClassPool(pool: ClassPoolEntry[]): void {
  inMemoryClassPool = pool;
  try {
    fs.writeFileSync(POOL_PATH, JSON.stringify(pool, null, 2), "utf-8");
  } catch (err) {
    console.warn("Could not save class pool to disk (read-only filesystem):", err);
  }
  syncClassPoolToSupabase(pool).catch((err) => {
    console.warn("Could not sync class pool to Supabase:", err);
  });
}

export async function saveClassPoolAsync(pool: ClassPoolEntry[]): Promise<void> {
  inMemoryClassPool = pool;
  let localSaved = false;
  try {
    fs.writeFileSync(POOL_PATH, JSON.stringify(pool, null, 2), "utf-8");
    localSaved = true;
  } catch (err) {
    console.warn("Could not save class pool to disk (read-only filesystem):", err);
  }
  const remoteSaved = await syncClassPoolToSupabase(pool);
  if (!localSaved && !remoteSaved) {
    throw new PersistenceUnavailableError();
  }
}

export async function addClassPoolEntryAsync(item: Omit<ClassPoolEntry, "addedAt">): Promise<ClassPoolEntry> {
  const pool = await getClassPoolAsync();
  const id = item.id.trim().toLowerCase().replace(/\s+/g, "-");
  const existingIdx = pool.findIndex((c) => c.id === id);
  const entry: ClassPoolEntry = {
    ...item,
    id,
    addedAt: new Date().toISOString(),
  };

  const updatedPool = [...pool];
  if (existingIdx >= 0) {
    updatedPool[existingIdx] = entry;
  } else {
    updatedPool.push(entry);
  }

  await saveClassPoolAsync(updatedPool);
  return entry;
}

export function addClassPoolEntry(item: Omit<ClassPoolEntry, "addedAt">): ClassPoolEntry {
  const pool = getClassPool();
  const id = item.id.trim().toLowerCase().replace(/\s+/g, "-");
  const existingIdx = pool.findIndex((c) => c.id === id);
  const entry: ClassPoolEntry = {
    ...item,
    id,
    addedAt: new Date().toISOString(),
  };

  const updatedPool = [...pool];
  if (existingIdx >= 0) {
    updatedPool[existingIdx] = entry;
  } else {
    updatedPool.push(entry);
  }
  saveClassPool(updatedPool);
  return entry;
}

export async function updateClassPoolEntryAsync(id: string, update: Partial<ClassPoolEntry>): Promise<ClassPoolEntry | null> {
  const pool = await getClassPoolAsync();
  const idx = pool.findIndex((c) => c.id === id);
  if (idx === -1) return null;
  const updatedPool = [...pool];
  updatedPool[idx] = { ...updatedPool[idx], ...update };
  await saveClassPoolAsync(updatedPool);
  return updatedPool[idx];
}

export function updateClassPoolEntry(id: string, update: Partial<ClassPoolEntry>): ClassPoolEntry | null {
  const pool = getClassPool();
  const idx = pool.findIndex((c) => c.id === id);
  if (idx === -1) return null;
  const updatedPool = [...pool];
  updatedPool[idx] = { ...updatedPool[idx], ...update };
  saveClassPool(updatedPool);
  return updatedPool[idx];
}

export async function deleteClassPoolEntryAsync(id: string): Promise<boolean> {
  const pool = await getClassPoolAsync();
  const filtered = pool.filter((c) => c.id !== id);
  if (filtered.length === pool.length) return false;
  await saveClassPoolAsync(filtered);
  return true;
}

export function deleteClassPoolEntry(id: string): boolean {
  const pool = getClassPool();
  const filtered = pool.filter((c) => c.id !== id);
  if (filtered.length === pool.length) return false;
  saveClassPool(filtered);
  return true;
}
