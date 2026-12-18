import crypto from "crypto";
import fs from "fs";
import path from "path";
import type { PublicHead, StoredHead } from "@/lib/types";
import { sortHeadsByCategory } from "@/lib/head-ordering";
import { PersistenceUnavailableError } from "./content-store";
import { fetchHeadsFromSupabase, syncHeadsToSupabase } from "./supabase-store";

const HEADS_PATH = path.join(process.cwd(), "src", "data", "heads-store.json");
const HEADS_REMOTE_TTL_MS = 3000;

let inMemoryHeads: StoredHead[] | null = null;
let lastRemoteHeadsFetchAt = 0;
let inFlightHeadsFetch: Promise<StoredHead[]> | null = null;

function readHeadsFromDisk(): StoredHead[] {
  if (!fs.existsSync(HEADS_PATH)) return [];

  const data: unknown = JSON.parse(fs.readFileSync(HEADS_PATH, "utf-8"));
  if (!Array.isArray(data)) {
    throw new Error("Sports heads store must contain a JSON array.");
  }
  return data as StoredHead[];
}

function loadHeads(): StoredHead[] {
  if (inMemoryHeads) return inMemoryHeads;
  const local = readHeadsFromDisk();
  inMemoryHeads = local;
  return local;
}

function writeHeadsToDisk(heads: StoredHead[]): boolean {
  try {
    fs.writeFileSync(HEADS_PATH, JSON.stringify(heads, null, 2), "utf-8");
    return true;
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    if (!errorMsg.includes("EROFS") && !errorMsg.includes("read-only")) {
      console.warn("Could not write to local heads-store.json:", errorMsg);
    }
    return false;
  }
}

function saveHeads(heads: StoredHead[]): void {
  inMemoryHeads = heads;
  lastRemoteHeadsFetchAt = Date.now();
  writeHeadsToDisk(heads);
  syncHeadsToSupabase(heads).catch((err) => {
    console.warn("Could not sync heads to Supabase:", err);
  });
}

async function saveHeadsAsync(heads: StoredHead[]): Promise<void> {
  inMemoryHeads = heads;
  lastRemoteHeadsFetchAt = Date.now();
  const localSaved = writeHeadsToDisk(heads);
  const remoteSaved = await syncHeadsToSupabase(heads);
  if (!localSaved && !remoteSaved) {
    throw new PersistenceUnavailableError();
  }
}

async function loadHeadsAsync(forceRefresh = false): Promise<StoredHead[]> {
  if (
    !forceRefresh &&
    inMemoryHeads &&
    Date.now() - lastRemoteHeadsFetchAt < HEADS_REMOTE_TTL_MS
  ) {
    return inMemoryHeads;
  }
  if (!forceRefresh && inFlightHeadsFetch) {
    return inFlightHeadsFetch;
  }

  const fetchPromise = (async () => {
    try {
      const remote = await fetchHeadsFromSupabase();
      lastRemoteHeadsFetchAt = Date.now();
      if (remote) {
        inMemoryHeads = remote;
        return remote;
      }
      const local = readHeadsFromDisk();
      inMemoryHeads = local;
      if (local.length > 0) {
        syncHeadsToSupabase(local).catch(() => {});
      }
      return local;
    } finally {
      if (!forceRefresh) {
        inFlightHeadsFetch = null;
      }
    }
  })();

  if (!forceRefresh) {
    inFlightHeadsFetch = fetchPromise;
  }
  return fetchPromise;
}

function toPublicHead(head: StoredHead): PublicHead {
  return {
    id: head.id,
    name: head.name,
    sportId: head.sportId,
    designation: head.designation,
    image: head.image,
    phone: head.phone,
    contactEmail: head.contactEmail,
    createdAt: head.createdAt,
  };
}

function cleanSlug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 12) || "sports";
}

function insertNearCategory(heads: StoredHead[], head: StoredHead): StoredHead[] {
  const key = head.sportId.toLowerCase().trim();
  let lastCategoryIndex = -1;
  for (let i = 0; i < heads.length; i++) {
    if (heads[i].sportId.toLowerCase().trim() === key) {
      lastCategoryIndex = i;
    }
  }
  const next = [...heads];
  if (lastCategoryIndex >= 0) {
    next.splice(lastCategoryIndex + 1, 0, head);
  } else {
    next.push(head);
  }
  return next;
}

export function getAllHeads(): StoredHead[] {
  return sortHeadsByCategory(loadHeads());
}

export async function getAllHeadsAsync(forceRefresh = false): Promise<StoredHead[]> {
  return sortHeadsByCategory(await loadHeadsAsync(forceRefresh));
}

export function getPublicHeads(): PublicHead[] {
  return sortHeadsByCategory(loadHeads()).map(toPublicHead);
}

export async function getPublicHeadsAsync(): Promise<PublicHead[]> {
  return sortHeadsByCategory(await loadHeadsAsync()).map(toPublicHead);
}

export function findHeadByEmail(email: string): StoredHead | null {
  const normalizedEmail = email.toLowerCase().trim();
  return loadHeads().find((head) => head.email.toLowerCase() === normalizedEmail) ?? null;
}

export async function findHeadByEmailAsync(email: string): Promise<StoredHead | null> {
  const normalizedEmail = email.toLowerCase().trim();
  return (await loadHeadsAsync()).find((head) => head.email.toLowerCase() === normalizedEmail) ?? null;
}

export function findHeadByCredentials(email: string, password: string): StoredHead | null {
  const head = findHeadByEmail(email);
  return head?.password === password ? head : null;
}

export async function findHeadByCredentialsAsync(
  email: string,
  password: string
): Promise<StoredHead | null> {
  const normalizedEmail = email.toLowerCase().trim();
  const head = (await loadHeadsAsync(true)).find(
    (entry) => entry.email.toLowerCase() === normalizedEmail
  );
  return head?.password === password ? head : null;
}

export function createHeadSessionProof(head: StoredHead, issuedAt: number): string {
  return crypto
    .createHmac("sha256", head.password)
    .update(`${head.id}:${head.email}:${issuedAt}`)
    .digest("hex");
}

export function verifyHeadSessionProof(head: StoredHead, issuedAt: number, proof: string): boolean {
  if (!/^[a-f0-9]{64}$/i.test(proof)) return false;
  const provided = Buffer.from(proof, "hex");
  const expected = Buffer.from(createHeadSessionProof(head, issuedAt), "hex");
  return provided.length === expected.length && crypto.timingSafeEqual(provided, expected);
}

function buildHeadRecord(
  heads: StoredHead[],
  input: {
    name: string;
    sportId: string;
    designation: string;
    image: string;
    phone: string;
    contactEmail: string;
  }
): { head: StoredHead; credentials: { email: string; password: string }; updatedHeads: StoredHead[] } {
  const nameSlug = cleanSlug(input.name);
  const sportSlug = cleanSlug(input.sportId);
  let email = "";
  do {
    email = `head.${nameSlug}.${sportSlug}.${crypto.randomInt(100, 1000)}@dcs.ntu.edu.pk`;
  } while (heads.some((head) => head.email.toLowerCase() === email));

  const password = `Head@${crypto.randomBytes(16).toString("base64url")}`;
  const head: StoredHead = {
    id: `head-${crypto.randomUUID()}`,
    name: input.name.trim(),
    sportId: input.sportId,
    designation: input.designation.trim(),
    image: input.image.trim(),
    phone: input.phone.trim(),
    contactEmail: input.contactEmail.trim().toLowerCase(),
    email,
    password,
    createdAt: new Date().toISOString(),
  };
  const updatedHeads = insertNearCategory(heads, head);
  return { head, credentials: { email, password }, updatedHeads };
}

export function createHead(input: {
  name: string;
  sportId: string;
  designation: string;
  image: string;
  phone: string;
  contactEmail: string;
}): { head: StoredHead; credentials: { email: string; password: string } } {
  const heads = loadHeads();
  const { head, credentials, updatedHeads } = buildHeadRecord(heads, input);
  saveHeads(updatedHeads);
  return { head, credentials };
}

export async function createHeadAsync(input: {
  name: string;
  sportId: string;
  designation: string;
  image: string;
  phone: string;
  contactEmail: string;
}): Promise<{ head: StoredHead; credentials: { email: string; password: string } }> {
  const heads = await loadHeadsAsync(true);
  const { head, credentials, updatedHeads } = buildHeadRecord(heads, input);
  await saveHeadsAsync(updatedHeads);
  return { head, credentials };
}

function applyHeadUpdate(
  heads: StoredHead[],
  id: string,
  updates: Partial<Pick<StoredHead, "name" | "sportId" | "designation" | "image" | "phone" | "contactEmail">>
): { updated: StoredHead; nextHeads: StoredHead[] } | null {
  const index = heads.findIndex((head) => head.id === id);
  if (index < 0) return null;

  const updated: StoredHead = {
    ...heads[index],
    ...updates,
    name: updates.name?.trim() ?? heads[index].name,
    designation: updates.designation?.trim() ?? heads[index].designation,
    image: updates.image?.trim() ?? heads[index].image,
    phone: updates.phone?.trim() ?? heads[index].phone,
    contactEmail: updates.contactEmail?.trim().toLowerCase() ?? heads[index].contactEmail,
  };
  let nextHeads: StoredHead[];
  if (updates.sportId && updates.sportId !== heads[index].sportId) {
    const remaining = heads.filter((head) => head.id !== id);
    nextHeads = insertNearCategory(remaining, updated);
  } else {
    nextHeads = [...heads];
    nextHeads[index] = updated;
  }
  return { updated, nextHeads };
}

export function updateHead(
  id: string,
  updates: Partial<Pick<StoredHead, "name" | "sportId" | "designation" | "image" | "phone" | "contactEmail">>
): StoredHead | null {
  const res = applyHeadUpdate(loadHeads(), id, updates);
  if (!res) return null;
  saveHeads(res.nextHeads);
  return res.updated;
}

export async function updateHeadAsync(
  id: string,
  updates: Partial<Pick<StoredHead, "name" | "sportId" | "designation" | "image" | "phone" | "contactEmail">>
): Promise<StoredHead | null> {
  const res = applyHeadUpdate(await loadHeadsAsync(true), id, updates);
  if (!res) return null;
  await saveHeadsAsync(res.nextHeads);
  return res.updated;
}

export function deleteHead(id: string): boolean {
  const heads = loadHeads();
  const remaining = heads.filter((head) => head.id !== id);
  if (remaining.length === heads.length) return false;
  saveHeads(remaining);
  return true;
}

export async function deleteHeadAsync(id: string): Promise<boolean> {
  const heads = await loadHeadsAsync(true);
  const remaining = heads.filter((head) => head.id !== id);
  if (remaining.length === heads.length) return false;
  await saveHeadsAsync(remaining);
  return true;
}
