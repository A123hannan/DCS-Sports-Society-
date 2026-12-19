import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  findHeadByCredentials: vi.fn(),
  createHeadSessionProof: vi.fn(),
  findUmpireByCredentials: vi.fn(),
  findClassRepByCredentials: vi.fn(),
  createClient: vi.fn(),
}));

vi.mock("@/lib/heads-store", () => ({
  findHeadByCredentials: mocks.findHeadByCredentials,
  createHeadSessionProof: mocks.createHeadSessionProof,
}));
vi.mock("@/lib/umpires-store", () => ({ findUmpireByCredentials: mocks.findUmpireByCredentials }));
vi.mock("@/lib/class-reps-store", () => ({ findClassRepByCredentials: mocks.findClassRepByCredentials }));
vi.mock("@supabase/supabase-js", () => ({ createClient: mocks.createClient }));

import { POST } from "./route";
import { hasValidAdminSession } from "@/lib/admin-session";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("sports head sign in", () => {
  it("issues a sport-scoped head session after credential verification", async () => {
    mocks.findHeadByCredentials.mockReturnValue({
      id: "head-1",
      name: "Cricket Lead",
      sportId: "cricket",
      email: "head.cricket@dcs.ntu.edu.pk",
      password: "private-password",
    });
    mocks.createHeadSessionProof.mockReturnValue("signed-head-proof");
    const request = new NextRequest("http://localhost/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "head.cricket@dcs.ntu.edu.pk", password: "private-password" }),
    });

    const response = await POST(request);
    const result = await response.json();
    const rawCookie = response.cookies.get("ntu_session")?.value;
    const session = rawCookie ? JSON.parse(Buffer.from(rawCookie, "base64").toString("utf-8")) : null;

    expect(result).toEqual({ ok: true, role: "head" });
    expect(session).not.toHaveProperty("adminProof");
    expect(session).toMatchObject({
      email: "head.cricket@dcs.ntu.edu.pk",
      role: "head",
      name: "Cricket Lead",
      headId: "head-1",
      sportId: "cricket",
      headProof: "signed-head-proof",
    });
  });

  it("signs admin sessions authenticated through the app_users table", async () => {
    vi.stubEnv("ADMIN_PASSWORD", "test-admin-session-secret");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");
    mocks.findHeadByCredentials.mockReturnValue(null);
    mocks.findUmpireByCredentials.mockReturnValue(null);
    mocks.findClassRepByCredentials.mockReturnValue(null);
    mocks.createClient.mockReturnValue({
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                email: "db-admin@example.com",
                role: "admin",
                name: "Database Admin",
                password_plain: "valid-password",
              },
              error: null,
            }),
          }),
        }),
      }),
    });
    const request = new NextRequest("http://localhost/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "db-admin@example.com", password: "valid-password" }),
    });

    const response = await POST(request);
    const rawCookie = response.cookies.get("ntu_session")?.value;
    const cookie = rawCookie ? `ntu_session=${rawCookie}` : "";
    const sessionRequest = new NextRequest("http://localhost/api/admin/heads", {
      headers: { cookie },
    });

    expect(response.status).toBe(200);
    expect(hasValidAdminSession(sessionRequest)).toBe(true);
  });
});
