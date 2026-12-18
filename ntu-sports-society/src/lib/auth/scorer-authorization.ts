import type { NextRequest } from "next/server";
import { createHmac, timingSafeEqual } from "crypto";
import * as headsStore from "@/lib/heads-store";
import { getAllEnrichedMatches } from "@/lib/match-store";
import { hasValidAdminSession } from "@/lib/admin-session";

interface ScorerIdentity {
  email: string;
  role: "admin" | "scorer" | "head";
  sportId?: string;
}

const SESSION_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

export function createScorerSessionProof(email: string, issuedAt: number): string {
  const secret = process.env.ADMIN_PASSWORD;
  if (!secret) throw new Error("Scorer session signing is not configured.");
  return createHmac("sha256", secret)
    .update(`scorer:${email.toLowerCase().trim()}:${issuedAt}`)
    .digest("hex");
}

function hasValidScorerProof(email: string, issuedAt: number, proof: string): boolean {
  if (!/^[a-f0-9]{64}$/i.test(proof)) return false;
  const provided = Buffer.from(proof, "hex");
  const expected = Buffer.from(createScorerSessionProof(email, issuedAt), "hex");
  return provided.length === expected.length && timingSafeEqual(provided, expected);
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
      !("email" in parsed)
    ) {
      return null;
    }
    const session = parsed as Record<string, unknown>;
    if (typeof session.email !== "string") return null;
    const email = session.email.toLowerCase().trim();
    if (session.role === "admin") {
      return hasValidAdminSession(req) ? { role: "admin", email } : null;
    }

    if (
      typeof session.iat !== "number" ||
      Date.now() - session.iat < 0 ||
      Date.now() - session.iat > SESSION_MAX_AGE
    ) {
      return null;
    }

    if (
      session.role === "scorer" &&
      typeof session.scorerProof === "string" &&
      hasValidScorerProof(email, session.iat, session.scorerProof)
    ) {
      return { role: "scorer", email };
    }

    if (
      session.role === "head" &&
      typeof session.headId === "string" &&
      typeof session.headProof === "string"
    ) {
      const head = headsStore.findHeadByEmail(email);
      if (
        head &&
        head.id === session.headId &&
        headsStore.verifyHeadSessionProof(head, session.iat, session.headProof)
      ) {
        return { role: "head", email, sportId: head.sportId };
      }
    }

    return null;
  } catch {
    return null;
  }
}

export async function getScorerIdentityAsync(req: NextRequest): Promise<ScorerIdentity | null> {
  const raw = req.cookies.get("ntu_session")?.value;
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(Buffer.from(raw, "base64").toString("utf-8"));
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      !("role" in parsed) ||
      !("email" in parsed)
    ) {
      return null;
    }
    const session = parsed as Record<string, unknown>;
    if (typeof session.email !== "string") return null;
    const email = session.email.toLowerCase().trim();
    if (session.role === "admin") {
      return hasValidAdminSession(req) ? { role: "admin", email } : null;
    }

    if (
      typeof session.iat !== "number" ||
      Date.now() - session.iat < 0 ||
      Date.now() - session.iat > SESSION_MAX_AGE
    ) {
      return null;
    }

    if (
      session.role === "scorer" &&
      typeof session.scorerProof === "string" &&
      hasValidScorerProof(email, session.iat, session.scorerProof)
    ) {
      return { role: "scorer", email };
    }

    if (
      session.role === "head" &&
      typeof session.headId === "string" &&
      typeof session.headProof === "string"
    ) {
      const head = Object.prototype.hasOwnProperty.call(headsStore, "findHeadByEmailAsync")
        ? await headsStore.findHeadByEmailAsync(email)
        : headsStore.findHeadByEmail(email);
      if (
        head &&
        head.id === session.headId &&
        headsStore.verifyHeadSessionProof(head, session.iat, session.headProof)
      ) {
        return { role: "head", email, sportId: head.sportId };
      }
    }

    return null;
  } catch {
    return null;
  }
}

export function canScoreMatch(
  identity: ScorerIdentity,
  matchId: string,
  matches = getAllEnrichedMatches(true)
): boolean {
  if (identity.role === "admin") return true;
  const match = matches.find((item) => item.id === matchId);
  if (!match) return false;
  if (identity.role === "head") return match.sportId === identity.sportId;
  return match.assignment?.umpireEmail?.toLowerCase().trim() === identity.email;
}
