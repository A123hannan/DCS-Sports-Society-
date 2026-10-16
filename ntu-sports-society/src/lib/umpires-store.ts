import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";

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

const DEFAULT_UMPIRES: StoredUmpire[] = [
  {
    id: "official-1",
    name: "Prof. Tariq Mahmood",
    email: "tariq@ntu.edu.pk",
    password: "Umpire@Tariq2026",
    role: "Chief Referee & Senior Umpire",
    phone: "+92 300 1234567",
    specialtySport: "Cricket",
    createdAt: new Date().toISOString(),
  },
  {
    id: "official-2",
    name: "Engr. Muhammad Bilal",
    email: "bilal@ntu.edu.pk",
    password: "Umpire@Bilal2026",
    role: "Field Umpire & Referee",
    phone: "+92 301 2345678",
    specialtySport: "Football",
    createdAt: new Date().toISOString(),
  },
  {
    id: "official-3",
    name: "Ali Hassan",
    email: "alihassan@dcs.ntu.edu.pk",
    password: "Umpire@Ali2026",
    role: "Head Scorer & Timekeeper",
    phone: "+92 302 3456789",
    specialtySport: "Badminton",
    createdAt: new Date().toISOString(),
  },
  {
    id: "official-4",
    name: "Usman Farooq",
    email: "usmanf@dcs.ntu.edu.pk",
    password: "Umpire@Usman2026",
    role: "Court Umpire & Scorer",
    phone: "+92 303 4567890",
    specialtySport: "Basketball",
    createdAt: new Date().toISOString(),
  },
];

function loadUmpires(): StoredUmpire[] {
  try {
    if (fs.existsSync(UMPIRES_PATH)) {
      const raw = fs.readFileSync(UMPIRES_PATH, "utf-8");
      const data = JSON.parse(raw);
      if (Array.isArray(data) && data.length > 0) {
        return data;
      }
    }
  } catch (err) {
    console.error("Error reading umpires store:", err);
  }
  // Initialize with defaults if file doesn't exist
  saveUmpires(DEFAULT_UMPIRES);
  return DEFAULT_UMPIRES;
}

function saveUmpires(umpires: StoredUmpire[]) {
  try {
    fs.writeFileSync(UMPIRES_PATH, JSON.stringify(umpires, null, 2), "utf-8");
  } catch (err) {
    console.error("Error writing umpires store:", err);
  }
}

export function getAllUmpires(): StoredUmpire[] {
  return loadUmpires();
}

export function generateUmpireCredentials(name: string): { email: string; password: string } {
  const cleanName = name
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 10) || "official";
  const randomNum = Math.floor(100 + Math.random() * 900);
  const email = `umpire.${cleanName}.${randomNum}@dcs.ntu.edu.pk`;

  // Secure memorable password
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
  const umpires = loadUmpires();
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
  saveUmpires(umpires);

  // Sync with Supabase app_users table asynchronously (best effort)
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (supabaseUrl && supabaseKey) {
      const supabase = createClient(supabaseUrl, supabaseKey);
      await supabase.from("app_users").upsert({
        email: newUmpire.email,
        name: newUmpire.name,
        role: "scorer",
        password_plain: newUmpire.password,
      });
    }
  } catch (err) {
    console.warn("Could not sync umpire to Supabase (local store used):", err);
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
