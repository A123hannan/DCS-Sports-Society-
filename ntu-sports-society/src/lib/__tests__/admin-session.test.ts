import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createAdminSessionProof, hasValidAdminSession } from "@/lib/admin-session";

afterEach(() => {
  vi.unstubAllEnvs();
});

function request(session: Record<string, unknown>) {
  const cookie = Buffer.from(JSON.stringify(session)).toString("base64");
  return new NextRequest("http://localhost/api/admin/heads", {
    headers: { cookie: `ntu_session=${cookie}` },
  });
}

describe("signed administrator session", () => {
  it("accepts a fresh proof bound to the administrator email and rejects tampering", () => {
    vi.stubEnv("ADMIN_PASSWORD", "test-only-admin-secret");
    const iat = Date.now();
    const session = {
      role: "admin",
      email: "admin@example.com",
      iat,
      adminProof: createAdminSessionProof("admin@example.com", iat),
    };

    expect(hasValidAdminSession(request(session))).toBe(true);
    expect(hasValidAdminSession(request({ ...session, email: "attacker@example.com" }))).toBe(false);
    expect(hasValidAdminSession(request({ ...session, role: "head" }))).toBe(false);
    expect(hasValidAdminSession(request({ ...session, iat: iat - 8 * 24 * 60 * 60 * 1000 }))).toBe(false);
  });
});
