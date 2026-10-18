import { createHmac, timingSafeEqual } from "crypto";
import type { NextRequest } from "next/server";

const SESSION_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

export function createAdminSessionProof(email: string, issuedAt: number): string {
  const secret = process.env.ADMIN_PASSWORD;
  if (!secret) throw new Error("Admin session signing is not configured.");
  return createHmac("sha256", secret)
    .update(`admin:${email}:${issuedAt}`)
    .digest("hex");
}

export function hasValidAdminSession(req: NextRequest): boolean {
  const raw = req.cookies.get("ntu_session")?.value;
  if (!raw) return false;

  try {
    const session = JSON.parse(Buffer.from(raw, "base64").toString("utf-8")) as {
      role?: string;
      email?: string;
      iat?: number;
      adminProof?: string;
    };
    if (
      session.role !== "admin" ||
      !session.email ||
      !session.iat ||
      !session.adminProof ||
      Date.now() - session.iat < 0 ||
      Date.now() - session.iat > SESSION_MAX_AGE ||
      !/^[a-f0-9]{64}$/i.test(session.adminProof)
    ) {
      return false;
    }
    const provided = Buffer.from(session.adminProof, "hex");
    const expected = Buffer.from(createAdminSessionProof(session.email, session.iat), "hex");
    return provided.length === expected.length && timingSafeEqual(provided, expected);
  } catch {
    return false;
  }
}
