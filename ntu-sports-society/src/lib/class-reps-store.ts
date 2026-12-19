import fs from "fs";
import path from "path";
import crypto from "crypto";
import { ClassRep } from "./types";
import { PersistenceUnavailableError } from "./content-store";
import {
  fetchClassRepsFromSupabase,
  syncClassRepsToSupabase,
} from "./supabase-store";

const REPS_PATH = path.join(process.cwd(), "src", "data", "class-reps-store.json");
const REPS_REMOTE_TTL_MS = 3000;

let inMemoryReps: ClassRep[] | null = null;
let lastRemoteRepsFetchAt = 0;
let inFlightRepsFetch: Promise<ClassRep[]> | null = null;

function readRepsFromDisk(): ClassRep[] {
  if (!fs.existsSync(REPS_PATH)) return [];
  const data: unknown = JSON.parse(fs.readFileSync(REPS_PATH, "utf-8"));
  if (!Array.isArray(data)) {
    throw new Error("Class representative store must contain a JSON array.");
  }
  return data as ClassRep[];
}

function writeRepsToDisk(reps: ClassRep[]): boolean {
  try {
    fs.writeFileSync(REPS_PATH, JSON.stringify(reps, null, 2), "utf-8");
    return true;
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    if (!errorMsg.includes("EROFS") && !errorMsg.includes("read-only")) {
      console.warn("Could not write to local class-reps-store.json:", errorMsg);
    }
    return false;
  }
}

export function getClassReps(): ClassRep[] {
  if (inMemoryReps) return inMemoryReps;
  const local = readRepsFromDisk();
  inMemoryReps = local;
  return local;
}

export async function getClassRepsAsync(forceRefresh = false): Promise<ClassRep[]> {
  if (
    !forceRefresh &&
    inMemoryReps &&
    Date.now() - lastRemoteRepsFetchAt < REPS_REMOTE_TTL_MS
  ) {
    return inMemoryReps;
  }
  if (!forceRefresh && inFlightRepsFetch) {
    return inFlightRepsFetch;
  }

  const fetchPromise = (async () => {
    try {
      const remote = await fetchClassRepsFromSupabase();
      lastRemoteRepsFetchAt = Date.now();
      if (remote) {
        inMemoryReps = remote;
        return remote;
      }
      const local = readRepsFromDisk();
      inMemoryReps = local;
      if (local.length > 0) {
        syncClassRepsToSupabase(local).catch(() => {});
      }
      return local;
    } finally {
      if (!forceRefresh) {
        inFlightRepsFetch = null;
      }
    }
  })();

  if (!forceRefresh) {
    inFlightRepsFetch = fetchPromise;
  }
  return fetchPromise;
}

export function saveClassReps(reps: ClassRep[]): void {
  inMemoryReps = reps;
  lastRemoteRepsFetchAt = Date.now();
  writeRepsToDisk(reps);
  syncClassRepsToSupabase(reps).catch((err) => {
    console.warn("Could not sync class reps to Supabase:", err);
  });
}

export async function saveClassRepsAsync(reps: ClassRep[]): Promise<void> {
  inMemoryReps = reps;
  lastRemoteRepsFetchAt = Date.now();
  const localSaved = writeRepsToDisk(reps);
  const remoteSaved = await syncClassRepsToSupabase(reps);
  if (!localSaved && !remoteSaved) {
    throw new PersistenceUnavailableError();
  }
}

export function deleteClassRepsForClasses(classIds: Set<string>): number {
  const reps = getClassReps();
  const remaining = reps.filter((rep) => !classIds.has(rep.classId));
  const deleted = reps.length - remaining.length;
  if (deleted > 0) saveClassReps(remaining);
  return deleted;
}

export async function deleteClassRepsForClassesAsync(classIds: Set<string>): Promise<number> {
  const reps = await getClassRepsAsync(true);
  const remaining = reps.filter((rep) => !classIds.has(rep.classId));
  const deleted = reps.length - remaining.length;
  if (deleted > 0) await saveClassRepsAsync(remaining);
  return deleted;
}

export function generateRepCredentials(className: string): { email: string; password: string } {
  const clean = className.toLowerCase().replace(/[^a-z0-9]/g, "");
  const randNum = Math.floor(100 + Math.random() * 900);
  const email = `rep.${clean || "class"}${randNum}@sports.ntu.edu.pk`;
  const password = `Rep@${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  return { email, password };
}

function buildClassRepRecord(data: {
  name: string;
  classId: string;
  sportIds: string[];
  email?: string;
  password?: string;
}): ClassRep {
  const creds = data.email && data.password
    ? { email: data.email.toLowerCase().trim(), password: data.password }
    : generateRepCredentials(data.classId);

  return {
    id: `rep-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    name: data.name,
    email: creds.email,
    password: creds.password,
    classId: data.classId,
    sportIds: data.sportIds ?? [],
    createdAt: new Date().toISOString(),
  };
}

export function createClassRep(data: {
  name: string;
  classId: string;
  sportIds: string[];
  email?: string;
  password?: string;
}): ClassRep {
  const reps = [...getClassReps()];
  const newRep = buildClassRepRecord(data);
  reps.push(newRep);
  saveClassReps(reps);
  return newRep;
}

export async function createClassRepAsync(data: {
  name: string;
  classId: string;
  sportIds: string[];
  email?: string;
  password?: string;
}): Promise<ClassRep> {
  const reps = [...(await getClassRepsAsync(true))];
  const newRep = buildClassRepRecord(data);
  reps.push(newRep);
  await saveClassRepsAsync(reps);
  return newRep;
}

export function updateClassRep(
  id: string,
  update: Partial<Pick<ClassRep, "name" | "classId" | "sportIds" | "password">>
): ClassRep | null {
  const reps = [...getClassReps()];
  const idx = reps.findIndex((r) => r.id === id);
  if (idx === -1) return null;
  reps[idx] = { ...reps[idx], ...update };
  saveClassReps(reps);
  return reps[idx];
}

export async function updateClassRepAsync(
  id: string,
  update: Partial<Pick<ClassRep, "name" | "classId" | "sportIds" | "password">>
): Promise<ClassRep | null> {
  const reps = [...(await getClassRepsAsync(true))];
  const idx = reps.findIndex((r) => r.id === id);
  if (idx === -1) return null;
  reps[idx] = { ...reps[idx], ...update };
  await saveClassRepsAsync(reps);
  return reps[idx];
}

export function deleteClassRep(id: string): boolean {
  const reps = getClassReps();
  const filtered = reps.filter((r) => r.id !== id);
  if (filtered.length === reps.length) return false;
  saveClassReps(filtered);
  return true;
}

export async function deleteClassRepAsync(id: string): Promise<boolean> {
  const reps = await getClassRepsAsync(true);
  const filtered = reps.filter((r) => r.id !== id);
  if (filtered.length === reps.length) return false;
  await saveClassRepsAsync(filtered);
  return true;
}

export function findClassRepByCredentials(email: string, password: string): ClassRep | null {
  const reps = getClassReps();
  const normalized = email.toLowerCase().trim();
  return reps.find((r) => r.email.toLowerCase().trim() === normalized && r.password === password) ?? null;
}

export async function findClassRepByCredentialsAsync(
  email: string,
  password: string
): Promise<ClassRep | null> {
  const reps = await getClassRepsAsync(true);
  const normalized = email.toLowerCase().trim();
  return reps.find((r) => r.email.toLowerCase().trim() === normalized && r.password === password) ?? null;
}

export function findClassRepByEmail(email: string): ClassRep | null {
  const reps = getClassReps();
  const normalized = email.toLowerCase().trim();
  return reps.find((r) => r.email.toLowerCase().trim() === normalized) ?? null;
}

export async function findClassRepByEmailAsync(email: string): Promise<ClassRep | null> {
  const reps = await getClassRepsAsync(true);
  const normalized = email.toLowerCase().trim();
  return reps.find((r) => r.email.toLowerCase().trim() === normalized) ?? null;
}
