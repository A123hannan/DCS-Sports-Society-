import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  hasValidAdminSession: vi.fn(() => true),
  getAllTournamentsAsync: vi.fn(async () => []),
  getActiveTournament: vi.fn(),
  getTournamentById: vi.fn(),
  getDefaultSportsConfig: vi.fn(() => [{ sportId: "cricket", name: "Cricket" }]),
  getClassPoolAsync: vi.fn(async () => [{ id: "bscs-1a" }, { id: "bscs-1b" }]),
  loadPortalContentAsync: vi.fn(),
  generateTournamentSchedule: vi.fn(),
  generateSchedule2: vi.fn(),
  validateSchedule3: vi.fn(() => []),
  getCustomScheduleTemplatesAsync: vi.fn(async () => []),
  getScheduleFingerprint: vi.fn(() => "fp-1"),
  getStoredMatchesAsync: vi.fn(async () => []),
  saveStoredMatchesAsync: vi.fn(async () => {}),
  hasAnyStartedMatch: vi.fn(() => false),
  hydrateMatchStoreFromSupabase: vi.fn(async () => {}),
  invalidateStoredScheduleAsync: vi.fn(async () => {}),
}));

vi.mock("@/lib/admin-session", () => ({
  hasValidAdminSession: mocks.hasValidAdminSession,
}));
vi.mock("@/lib/tournament-store", () => ({
  getActiveTournament: mocks.getActiveTournament,
  getAllTournamentsAsync: mocks.getAllTournamentsAsync,
  getDefaultSportsConfig: mocks.getDefaultSportsConfig,
  getTournamentById: mocks.getTournamentById,
}));
vi.mock("@/lib/class-pool-store", () => ({
  getClassPoolAsync: mocks.getClassPoolAsync,
}));
vi.mock("@/lib/content-store", () => ({
  loadPortalContentAsync: mocks.loadPortalContentAsync,
  PersistenceUnavailableError: class PersistenceUnavailableError extends Error {},
}));
vi.mock("@/lib/scheduler", () => ({
  generateTournamentSchedule: mocks.generateTournamentSchedule,
  generateSchedule2: mocks.generateSchedule2,
  validateSchedule3: mocks.validateSchedule3,
}));
vi.mock("@/lib/scheduler/schedule3", () => ({
  validateSchedule3: mocks.validateSchedule3,
}));
vi.mock("@/lib/custom-schedule-store", () => ({
  getCustomScheduleTemplatesAsync: mocks.getCustomScheduleTemplatesAsync,
}));
vi.mock("@/lib/schedule-store", () => ({
  getScheduleFingerprint: mocks.getScheduleFingerprint,
  getStoredMatchesAsync: mocks.getStoredMatchesAsync,
  saveStoredMatchesAsync: mocks.saveStoredMatchesAsync,
}));
vi.mock("@/lib/match-store", () => ({
  hasAnyStartedMatch: mocks.hasAnyStartedMatch,
  hydrateMatchStoreFromSupabase: mocks.hydrateMatchStoreFromSupabase,
  invalidateStoredScheduleAsync: mocks.invalidateStoredScheduleAsync,
}));

import { POST } from "./route";

function makeConfig(status: "upcoming" | "live" | "completed") {
  return {
    id: "tourn-2026",
    name: "NTU DCS Annual Sports Gala 2026",
    session: "Fall 2026",
    status,
    days: 2,
    startDate: "2026-12-21",
    dayTimings: [
      { day: 1, startTime: "12:00", endTime: "16:20" },
      { day: 2, startTime: "11:00", endTime: "16:20" },
    ],
    announcementNotice: "",
    updatedAt: "2026-12-16T00:00:00.000Z",
  };
}

function makeRequest(body: unknown) {
  return new NextRequest("http://localhost/api/admin/schedule/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/admin/schedule/generate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.hasValidAdminSession.mockReturnValue(true);
    mocks.getActiveTournament.mockReturnValue({
      id: "tourn-2026",
      name: "NTU DCS Annual Sports Gala 2026",
      session: "Fall 2026",
      status: "registration",
      sports: [{ sportId: "cricket", name: "Cricket" }],
    });
    mocks.generateTournamentSchedule.mockReturnValue({
      success: true,
      matches: [{ id: "m1" }],
    });
    mocks.generateSchedule2.mockReturnValue({
      success: true,
      matches: [{ id: "s2-m1" }],
    });
  });

  it("force-hydrates Supabase schedule and match stores and generates when tournament is upcoming", async () => {
    mocks.loadPortalContentAsync.mockResolvedValue({ tournament: makeConfig("upcoming") });
    mocks.hasAnyStartedMatch.mockReturnValue(true);

    const response = await POST(makeRequest({ strategy: "schedule1" }));
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.success).toBe(true);
    expect(mocks.hydrateMatchStoreFromSupabase).toHaveBeenCalledWith(true);
    expect(mocks.getStoredMatchesAsync).toHaveBeenCalledWith(true);
  });

  it("returns 409 when tournament is live and a match has started", async () => {
    mocks.loadPortalContentAsync.mockResolvedValue({ tournament: makeConfig("live") });
    mocks.hasAnyStartedMatch.mockReturnValue(true);

    const response = await POST(makeRequest({ strategy: "schedule2" }));
    const data = await response.json();

    expect(response.status).toBe(409);
    expect(data.error).toMatch(/after a match has started/i);
  });
});
