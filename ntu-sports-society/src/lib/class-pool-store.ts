import fs from "fs";
import path from "path";
import { ClassPoolEntry } from "./types";
import defaultClassesJson from "@/data/classes.json";

const POOL_PATH = path.join(process.cwd(), "src", "data", "class-pool-store.json");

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
  try {
    if (fs.existsSync(POOL_PATH)) {
      const raw = fs.readFileSync(POOL_PATH, "utf-8");
      const data = JSON.parse(raw);
      if (Array.isArray(data)) return data;
    }
  } catch (err) {
    console.error("Error reading class pool store:", err);
  }
  // Initialize with initial classes and save
  const initial = getInitialPool();
  saveClassPool(initial);
  return initial;
}

export function saveClassPool(pool: ClassPoolEntry[]): void {
  try {
    fs.writeFileSync(POOL_PATH, JSON.stringify(pool, null, 2), "utf-8");
  } catch (err) {
    console.error("Error saving class pool store:", err);
  }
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

  if (existingIdx >= 0) {
    pool[existingIdx] = entry;
  } else {
    pool.push(entry);
  }
  saveClassPool(pool);
  return entry;
}

export function updateClassPoolEntry(id: string, update: Partial<ClassPoolEntry>): ClassPoolEntry | null {
  const pool = getClassPool();
  const idx = pool.findIndex((c) => c.id === id);
  if (idx === -1) return null;
  pool[idx] = { ...pool[idx], ...update };
  saveClassPool(pool);
  return pool[idx];
}

export function deleteClassPoolEntry(id: string): boolean {
  const pool = getClassPool();
  const filtered = pool.filter((c) => c.id !== id);
  if (filtered.length === pool.length) return false;
  saveClassPool(filtered);
  return true;
}
