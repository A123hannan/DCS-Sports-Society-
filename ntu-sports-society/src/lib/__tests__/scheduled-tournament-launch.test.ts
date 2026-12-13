import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  loadPortalContentAsync: vi.fn(),
  updateTournamentConfigAsync: vi.fn(),
  getClassPool: vi.fn(),
  resetMatchProgressForLaunch: vi.fn(),
  getScheduleFingerprint: vi.fn(),
  isScheduleGenerated: vi.fn(),
  syncTournamentFromConfig: vi.fn(),
}));

vi.mock("@/lib/content-store", () => ({
  loadPortalContentAsync: mocks.loadPortalContentAsync,
  updateTournamentConfigAsync: mocks.updateTournamentConfigAsync,
}));
vi.mock("@/lib/class-pool-store", () => ({
  getClassPool: mocks.getClassPool,
}));
vi.mock("@/lib/match-store", () => ({
  resetMatchProgressForLaunch: mocks.resetMatchProgressForLaunch,
}));
vi.mock("@/lib/schedule-store", () => ({
  getScheduleFingerprint: mocks.getScheduleFingerprint,
  isScheduleGenerated: mocks.isScheduleGenerated,
}));
vi.mock("@/lib/tournament-store", () => ({
  syncTournamentFromConfig: mocks.syncTournamentFromConfig,
}));

import { activateScheduledTournamentIfDue } from "../scheduled-tournament-launch";

describe("activateScheduledTournamentIfDue", () => {
  const scheduledTournament = {
    id: "tournament-1",
    status: "upcoming",
    scheduleLaunchAt: "2026-12-12T10:00",
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getScheduleFingerprint.mockReturnValue("schedule-fingerprint");
    mocks.getClassPool.mockReturnValue([{ id: "class-1" }]);
  });

  it("keeps the tournament upcoming before its scheduled Pakistan time", async () => {
    mocks.loadPortalContentAsync.mockResolvedValue({
      tournament: scheduledTournament,
    });

    const result = await activateScheduledTournamentIfDue(
      Date.parse("2026-12-12T09:59:59+05:00"),
    );

    expect(result).toEqual({
      status: "upcoming",
      launched: false,
      pending: true,
    });
    expect(mocks.updateTournamentConfigAsync).not.toHaveBeenCalled();
  });

  it("publishes the generated schedule when the launch time is reached", async () => {
    mocks.loadPortalContentAsync.mockResolvedValue({
      tournament: scheduledTournament,
    });
    mocks.isScheduleGenerated.mockReturnValue(true);
    mocks.updateTournamentConfigAsync.mockResolvedValue({
      ...scheduledTournament,
      status: "live",
      scheduleLaunchAt: "",
    });

    const result = await activateScheduledTournamentIfDue(
      Date.parse("2026-12-12T10:00:00+05:00"),
    );

    expect(result).toEqual({ status: "live", launched: true });
    expect(mocks.updateTournamentConfigAsync).toHaveBeenCalledWith({
      status: "live",
      scheduleLaunchAt: "",
    });
    expect(mocks.syncTournamentFromConfig).toHaveBeenCalled();
    expect(mocks.resetMatchProgressForLaunch).toHaveBeenCalledOnce();
  });

  it("does not publish when the generated schedule is missing or stale", async () => {
    mocks.loadPortalContentAsync.mockResolvedValue({
      tournament: scheduledTournament,
    });
    mocks.isScheduleGenerated.mockReturnValue(false);

    const result = await activateScheduledTournamentIfDue(
      Date.parse("2026-12-12T10:00:00+05:00"),
    );

    expect(result).toMatchObject({
      status: "upcoming",
      launched: false,
      error: "Generate and validate the tournament schedule before it can launch.",
    });
    expect(mocks.updateTournamentConfigAsync).not.toHaveBeenCalled();
    expect(mocks.resetMatchProgressForLaunch).not.toHaveBeenCalled();
  });
});
