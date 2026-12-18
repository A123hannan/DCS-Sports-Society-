import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";
import { PersistenceUnavailableError } from "./content-store";
import { fetchUmpiresFromSupabase, syncUmpiresToSupabase } from "./supabase-store";

export interface StoredUmpire {
  id: string;
  name: string;
  email: string;
  password: string;
  role: string;
  phone?: string;
  specialtySport?: string;
  createdAt: string;
}

const UMPIRES_PATH = path.join(process.cwd(), "src", "data", "umpires-store.json");
const UMPIRES_REMOTE_TTL_MS = 3000;

const DEFAULT_UMPIRES: StoredUmpire[] = [
  {
    id: "official-1",
    name: "Prof. Tariq Mahmood",
    email: "tariq@ntu.edu.pk",
    password: "Umpire@Tariq2026",
    role: "Chief Referee & Senior Umpire",
    phone: "+92 300 1234567",
    specialtySport: "Cricket",
    createdAt: "2026-10-15T10:16:29.291Z",
  },
  {
    id: "official-2",
    name: "Engr. Muhammad Bilal",
    email: "bilal@ntu.edu.pk",
    password: "Umpire@Bilal2026",
    role: "Field Umpire & Referee",
    phone: "+92 301 2345678",
    specialtySport: "Football",
    createdAt: "2026-10-15T10:16:29.292Z",
  },
  {
    id: "official-3",
    name: "Ali Hassan",
    email: "alihassan@dcs.ntu.edu.pk",
    password: "Umpire@Ali2026",
    role: "Head Scorer & Timekeeper",
    phone: "+92 302 3456789",
    specialtySport: "Badminton",
    createdAt: "2026-10-15T10:16:29.292Z",
  },
  {
    id: "official-4",
    name: "Usman Farooq",
    email: "usmanf@dcs.ntu.edu.pk",
    password: "Umpire@Usman2026",
    role: "Court Umpire & Scorer",
    phone: "+92 303 4567890",
    specialtySport: "Basketball",
    createdAt: "2026-10-15T10:16:29.292Z",
  },
];

let inMemoryUmpires: StoredUmpire[] | null = null;
let lastRemoteUmpiresFetchAt = 0;
let inFlightUmpiresFetch: Promise<StoredUmpire[]> | null = null;

function readUmpiresFromDisk(): StoredUmpire[] {
  try {
    if (fs.existsSync(UMPIRES_PATH)) {
      const raw = fs.readFileSync(UMPIRES_PATH, "utf-8");
      const data = JSON.parse(raw);
      if (Array.isArray(data) && data.length > 0) {
        return data as StoredUmpire[];
      }
    }
  } catch (err) {
    console.error("Error reading umpires store:", err);
  }
  return DEFAULT_UMPIRES;
}

function loadUmpires(): StoredUmpire[] {
  if (inMemoryUmpires) return inMemoryUmpires;
  const local = readUmpiresFromDisk();
  inMemoryUmpires = local;
  return local;
}

function writeUmpiresToDisk(umpires: StoredUmpire[]): boolean {
  try {
    fs.writeFileSync(UMPIRES_PATH, JSON.stringify(umpires, null, 2), "utf-8");
    return true;
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    if (!errorMsg.includes("EROFS") && !errorMsg.includes("read-only")) {
      console.warn("Could not write to local umpires-store.json:", errorMsg);
    }
    return false;
  }
}

function saveUmpires(umpires: StoredUmpire[]) {
  inMemoryUmpires = umpires;
  lastRemoteUmpiresFetchAt = Date.now();
  writeUmpiresToDisk(umpires);
  syncUmpiresToSupabase(umpires).catch((err) => {
    console.warn("Could not sync umpires to Supabase:", err);
  });
}

async function saveUmpiresAsync(umpires: StoredUmpire[]): Promise<void> {
  inMemoryUmpires = umpires;
  lastRemoteUmpiresFetchAt = Date.now();
  const localSaved = writeUmpiresToDisk(umpires);
  const remoteSaved = await syncUmpiresToSupabase(umpires);
  if (!localSaved && !remoteSaved) {
    throw new PersistenceUnavailableError();
  }
}

export function getAllUmpires(): StoredUmpire[] {
  return loadUmpires();
}

export async function getAllUmpiresAsync(forceRefresh = false): Promise<StoredUmpire[]> {
  if (
    !forceRefresh &&
    inMemoryUmpires &&
    Date.now() - lastRemoteUmpiresFetchAt < UMPIRES_REMOTE_TTL_MS
  ) {
    return inMemoryUmpires;
  }
  if (!forceRefresh && inFlightUmpiresFetch) {
    return inFlightUmpiresFetch;
  }

  const fetchPromise = (async () => {
    try {
      const remote = await fetchUmpiresFromSupabase();
      lastRemoteUmpiresFetchAt = Date.now();
      if (remote) {
        inMemoryUmpires = remote;
        return remote;
      }
      const local = readUmpiresFromDisk();
      inMemoryUmpires = local;
      syncUmpiresToSupabase(local).catch(() => {});
      return local;
    } finally {
      if (!forceRefresh) {
        inFlightUmpiresFetch = null;
      }
    }
  })();

  if (!forceRefresh) {
    inFlightUmpiresFetch = fetchPromise;
  }
  return fetchPromise;
}

export function generateUmpireCredentials(name: string): { email: string; password: string } {
  const cleanName = name
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 10) || "official";
  const randomNum = Math.floor(100 + Math.random() * 900);
  const email = `umpire.${cleanName}.${randomNum}@dcs.ntu.edu.pk`;

  const symbols = ["!", "@", "#", "$", "*"];
  const randomSymbol = symbols[Math.floor(Math.random() * symbols.length)];
  const randomPin = Math.floor(1000 + Math.random() * 9000);
  const capitalized = cleanName.charAt(0).toUpperCase() + cleanName.slice(1);
  const password = `Umpire@${capitalized}${randomPin}${randomSymbol}`;

  return { email, password };
}

export async function addUmpire(data: {
  name: string;
  role?: string;
  phone?: string;
  specialtySport?: string;
  customEmail?: string;
  customPassword?: string;
}): Promise<StoredUmpire> {
  const umpires = [...(await getAllUmpiresAsync(true))];
  const generated = generateUmpireCredentials(data.name);

  const email = (data.customEmail && data.customEmail.trim().length > 3)
    ? data.customEmail.toLowerCase().trim()
    : generated.email;

  const password = (data.customPassword && data.customPassword.trim().length >= 4)
    ? data.customPassword.trim()
    : generated.password;

  const newUmpire: StoredUmpire = {
    id: `umpire-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    name: data.name.trim(),
    email,
    password,
    role: data.role?.trim() || "Match Umpire & Live Scorer",
    phone: data.phone?.trim() || "",
    specialtySport: data.specialtySport?.trim() || "All Sports",
    createdAt: new Date().toISOString(),
  };

  umpires.push(newUmpire);
  await saveUmpiresAsync(umpires);

  // Sync with Supabase app_users table asynchronously (best effort)
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (supabaseUrl && supabaseKey) {
      const supabase = createClient(supabaseUrl, supabaseKey);
      await supabase.from("app_users").upsert(
        {
          email: newUmpire.email,
          name: newUmpire.name,
          role: "scorer",
          password_plain: newUmpire.password,
        },
        { onConflict: "email" }
      );
    }
  } catch (err) {
    console.warn("Could not sync umpire to app_users (portal_content store used):", err);
  }

  return newUmpire;
}

export function deleteUmpire(id: string): boolean {
  const umpires = loadUmpires();
  const filtered = umpires.filter((u) => u.id !== id);
  if (filtered.length !== umpires.length) {
    saveUmpires(filtered);
    return true;
  }
  return false;
}

export async function deleteUmpireAsync(id: string): Promise<boolean> {
  const umpires = await getAllUmpiresAsync(true);
  const filtered = umpires.filter((u) => u.id !== id);
  if (filtered.length === umpires.length) return false;
  await saveUmpiresAsync(filtered);
  return true;
}

export function findUmpireByCredentials(email: string, password: string): StoredUmpire | null {
  const umpires = loadUmpires();
  const normalizedEmail = email.toLowerCase().trim();
  return (
    umpires.find(
      (u) =>
        u.email.toLowerCase().trim() === normalizedEmail &&
        u.password === password
    ) || null
  );
}

export async function findUmpireByCredentialsAsync(
  email: string,
  password: string
): Promise<StoredUmpire | null> {
  const umpires = await getAllUmpiresAsync(true);
  const normalizedEmail = email.toLowerCase().trim();
  return (
    umpires.find(
      (u) =>
        u.email.toLowerCase().trim() === normalizedEmail &&
        u.password === password
    ) || null
  );
}
