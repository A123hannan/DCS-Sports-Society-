import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createFastSupabaseFetch,
  isSupabaseTemporarilyUnavailable,
  markSupabaseUnavailable,
  resetSupabaseAvailability,
} from "../supabase-store";

describe("Supabase fast-fail & circuit breaker", () => {
  afterEach(() => {
    resetSupabaseAvailability();
    vi.restoreAllMocks();
  });

  it("opens the circuit breaker on network errors and resets on recovery", async () => {
    expect(isSupabaseTemporarilyUnavailable()).toBe(false);

    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(
      new TypeError("fetch failed: ENOTFOUND")
    );
    const fastFetch = createFastSupabaseFetch(500);

    await expect(fastFetch("https://example.supabase.co/rest/v1/portal_content")).rejects.toThrow();
    expect(isSupabaseTemporarilyUnavailable()).toBe(true);

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true }), { status: 200 })
    );
    const res = await fastFetch("https://example.supabase.co/rest/v1/portal_content");
    expect(res.ok).toBe(true);
    expect(isSupabaseTemporarilyUnavailable()).toBe(false);
  });

  it("can manually mark and reset availability", () => {
    markSupabaseUnavailable();
    expect(isSupabaseTemporarilyUnavailable()).toBe(true);
    resetSupabaseAvailability();
    expect(isSupabaseTemporarilyUnavailable()).toBe(false);
  });
});
