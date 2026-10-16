import fs from "fs";
import path from "path";
import crypto from "crypto";
import { ClassRep } from "./types";

const REPS_PATH = path.join(process.cwd(), "src", "data", "class-reps-store.json");

export function getClassReps(): ClassRep[] {
  try {
    if (fs.existsSync(REPS_PATH)) {
      const raw = fs.readFileSync(REPS_PATH, "utf-8");
      const data = JSON.parse(raw);
      if (Array.isArray(data)) return data;
    }
  } catch (err) {
    console.error("Error reading class-reps-store:", err);
  }
  return [];
}

export function saveClassReps(reps: ClassRep[]): void {
  try {
    fs.writeFileSync(REPS_PATH, JSON.stringify(reps, null, 2), "utf-8");
  } catch (err) {
    console.error("Error saving class-reps-store:", err);
  }
}

export function generateRepCredentials(className: string): { email: string; password: string } {
  const clean = className.toLowerCase().replace(/[^a-z0-9]/g, "");
  const randNum = Math.floor(100 + Math.random() * 900);
  const email = `rep.${clean || "class"}${randNum}@sports.ntu.edu.pk`;
  const password = `Rep@${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  return { email, password };
}

export function createClassRep(data: {
  name: string;
  classId: string;
  sportIds: string[];
  email?: string;
  password?: string;
}): ClassRep {
  const reps = getClassReps();
  const creds = data.email && data.password
    ? { email: data.email.toLowerCase().trim(), password: data.password }
    : generateRepCredentials(data.classId);

  const newRep: ClassRep = {
    id: `rep-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    name: data.name,
    email: creds.email,
    password: creds.password,
    classId: data.classId,
    sportIds: data.sportIds ?? [],
    createdAt: new Date().toISOString(),
  };

  reps.push(newRep);
  saveClassReps(reps);
  return newRep;
}

export function updateClassRep(
  id: string,
  update: Partial<Pick<ClassRep, "name" | "classId" | "sportIds" | "password">>
): ClassRep | null {
  const reps = getClassReps();
  const idx = reps.findIndex((r) => r.id === id);
  if (idx === -1) return null;
  reps[idx] = { ...reps[idx], ...update };
  saveClassReps(reps);
  return reps[idx];
}

export function deleteClassRep(id: string): boolean {
  const reps = getClassReps();
  const filtered = reps.filter((r) => r.id !== id);
  if (filtered.length === reps.length) return false;
  saveClassReps(filtered);
  return true;
}

export function findClassRepByCredentials(email: string, password: string): ClassRep | null {
  const reps = getClassReps();
  const normalized = email.toLowerCase().trim();
  return reps.find((r) => r.email.toLowerCase().trim() === normalized && r.password === password) ?? null;
}

export function findClassRepByEmail(email: string): ClassRep | null {
  const reps = getClassReps();
  const normalized = email.toLowerCase().trim();
  return reps.find((r) => r.email.toLowerCase().trim() === normalized) ?? null;
}
