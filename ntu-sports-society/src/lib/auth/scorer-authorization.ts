import type { NextRequest } from "next/server";
import { getAllEnrichedMatches } from "@/lib/match-store";

interface ScorerIdentity {
  email: string;
  role: "admin" | "scorer";
}

export function getScorerIdentity(req: NextRequest): ScorerIdentity | null {
  const raw = req.cookies.get("ntu_session")?.value;
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(Buffer.from(raw, "base64").toString("utf-8"));
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      !("role" in parsed) ||
      !("email" in parsed) ||
      (parsed.role !== "admin" && parsed.role !== "scorer") ||
      typeof parsed.email !== "string"
    ) {
      return null;
    }
    return { role: parsed.role, email: parsed.email.toLowerCase().trim() };
  } catch {
    return null;
  }
}

export function canScoreMatch(identity: ScorerIdentity, matchId: string): boolean {
  if (identity.role === "admin") return true;
  const match = getAllEnrichedMatches(true).find((item) => item.id === matchId);
  return match?.assignment?.umpireEmail.toLowerCase().trim() === identity.email;
}
