import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { Tournament } from "@/lib/types";
import type { TournamentConfig } from "@/lib/content-store";

const mocks = vi.hoisted(() => ({
  tournaments: [] as Tournament[],
  portalContent: { tournament: {} as TournamentConfig },
  reps: [] as Array<{ id: string; classId: string }>,
  getAllTournaments: vi.fn(),
  getActiveTournament: vi.fn(),
  getTournamentById: vi.fn(),
  createTournament: vi.fn(),
  updateTournament: vi.fn(),
  deleteTournament: vi.fn(),
  setTournamentStatus: vi.fn(),
  syncTournamentFromConfig: vi.fn(),
  loadPortalContent: vi.fn(),
  updateTournamentConfig: vi.fn(),
  resetTournamentConfig: vi.fn(),
  getClassPool: vi.fn(),
  getClassPoolAsync: vi.fn(async () => mocks.getClassPool()),
  deleteClassRepsForClasses: vi.fn(),
  getClassReps: vi.fn(),
  invalidateStoredSchedule: vi.fn(),
  invalidateStoredScheduleAsync: vi.fn(async () => {}),
  resetMatchProgressForLaunch: vi.fn(),
  getScheduleFingerprint: vi.fn(),
  isScheduleGenerated: vi.fn(),
  getStoredMatchesAsync: vi.fn(async () => []),
}));

vi.mock("@/lib/tournament-store", () => ({
  getAllTournaments: mocks.getAllTournaments,
  getAllTournamentsAsync: vi.fn(async () => mocks.getAllTournaments()),
  getActiveTournament: mocks.getActiveTournament,
  getTournamentById: mocks.getTournamentById,
  createTournament: mocks.createTournament,
  updateTournament: mocks.updateTournament,
  deleteTournament: mocks.deleteTournament,
  setTournamentStatus: mocks.setTournamentStatus,
  getDefaultDayTimings: (days: number) => Array.from({ length: days }, (_, index) => ({
    day: index + 1,
    startMinutes: 540,
    endMinutes: 980,
  })),
  hasTournamentStoreFile: () => true,
  syncTournamentFromConfig: mocks.syncTournamentFromConfig,
}));
vi.mock("@/lib/content-store", () => ({
  loadPortalContent: mocks.loadPortalContent,
  loadPortalContentAsync: vi.fn(async () => mocks.loadPortalContent()),
  resetTournamentConfig: mocks.resetTournamentConfig,
  updateTournamentConfig: mocks.updateTournamentConfig,
}));
vi.mock("@/lib/class-pool-store", () => ({
  getClassPool: mocks.getClassPool,
  getClassPoolAsync: mocks.getClassPoolAsync,
}));
vi.mock("@/lib/class-reps-store", () => ({
  deleteClassRepsForClasses: mocks.deleteClassRepsForClasses,
  getClassReps: mocks.getClassReps,
}));
vi.mock("@/lib/match-store", () => ({
  invalidateStoredSchedule: mocks.invalidateStoredSchedule,
  invalidateStoredScheduleAsync: vi.fn(async (purgeAudit?: boolean) => {
    mocks.invalidateStoredSchedule(purgeAudit);
  }),
  resetMatchProgressForLaunch: mocks.resetMatchProgressForLaunch,
}));
vi.mock("@/lib/schedule-store", () => ({
  getScheduleFingerprint: mocks.getScheduleFingerprint,
  isScheduleGenerated: mocks.isScheduleGenerated,
}));

import { DELETE, POST, PUT } from "./route";

function createTournament(
  id: string,
  status: Tournament["status"],
  classes: string[]
): Tournament {
  return {
    id,
    name: `Tournament ${id}`,
    session: "Fall 2026",
    status,
    days: 5,
    startDate: "2026-10-20",
    dayTimings: Array.from({ length: 5 }, (_, index) => ({
      day: index + 1,
      startMinutes: 540,
      endMinutes: 980,
    })),
    sports: [],
    classes,
    createdAt: "2026-10-01T00:00:00.000Z",
    updatedAt: "2026-10-01T00:00:00.000Z",
  };
}

function jsonRequest(method: string, body: unknown) {
  return new NextRequest("http://localhost/api/admin/tournament", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("/api/admin/tournament CRUD", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.tournaments = [
      createTournament("current", "registration", ["shared", "current-only"]),
      createTournament("archived-draft", "draft", ["shared", "orphan"]),
    ];
    mocks.portalContent.tournament = {
      id: "current",
      name: "Tournament current",
      session: "Fall 2026",
      edition: "Sports Gala",
      status: "upcoming",
      startDate: "2026-10-20",
      endDate: "2026-10-24",
      days: 5,
      dayStartTime: "09:00",
      dayEndTime: "16:20",
      dayTimings: Array.from({ length: 5 }, (_, index) => ({
        day: index + 1,
        startTime: "09:00",
        endTime: "16:20",
      })),
      timing: "9:00 AM – 4:20 PM daily",
      venue: "Main Ground",
      description: "",
      announcementNotice: "",
      updatedAt: "2026-10-01T00:00:00.000Z",
    };
    mocks.getAllTournaments.mockImplementation(() => mocks.tournaments);
    mocks.getActiveTournament.mockImplementation(
      () => mocks.tournaments.find((item) => item.status === "live" || item.status === "registration") ?? null
    );
    mocks.getTournamentById.mockImplementation(
      (id: string) => mocks.tournaments.find((item) => item.id === id) ?? null
    );
    mocks.createTournament.mockImplementation((data: Partial<Tournament>) => {
      const created = createTournament(
        data.id ?? "created",
        data.status ?? "draft",
        data.classes ?? []
      );
      Object.assign(created, data);
      mocks.tournaments.push(created);
      return created;
    });
    mocks.setTournamentStatus.mockImplementation((id: string, status: Tournament["status"]) => {
      const item = mocks.tournaments.find((tournament) => tournament.id === id);
      if (!item) return null;
      for (const other of mocks.tournaments) {
        if (other.id !== id && status === "registration") {
          if (other.status === "live") other.status = "completed";
          if (other.status === "registration") other.status = "draft";
        }
      }
      item.status = status;
      return item;
    });
    mocks.deleteTournament.mockImplementation((id: string) => {
      const index = mocks.tournaments.findIndex((item) => item.id === id);
      if (index < 0) return false;
      mocks.tournaments.splice(index, 1);
      return true;
    });
    mocks.updateTournamentConfig.mockImplementation((updates: Partial<TournamentConfig>) => {
      mocks.portalContent.tournament = {
        ...mocks.portalContent.tournament,
        ...updates,
      };
      return mocks.portalContent.tournament;
    });
    mocks.updateTournament.mockImplementation((id: string, updates: Partial<Tournament>) => {
      const item = mocks.tournaments.find((tournament) => tournament.id === id);
      if (!item) return null;
      Object.assign(item, updates);
      return item;
    });
    mocks.loadPortalContent.mockImplementation(() => mocks.portalContent);
    mocks.syncTournamentFromConfig.mockImplementation((config: TournamentConfig) => {
      const item = mocks.tournaments.find((tournament) => tournament.id === config.id);
      if (item) {
        item.name = config.name;
        item.status = config.status === "live" ? "live" : "registration";
      }
      return item;
    });
    mocks.getClassPool.mockReturnValue([{ id: "shared" }, { id: "current-only" }]);
    mocks.deleteClassRepsForClasses.mockImplementation((classIds: Set<string>) =>
      mocks.reps.filter((rep) => classIds.has(rep.classId)).length
    );
    mocks.getClassReps.mockReturnValue(mocks.reps);
    mocks.isScheduleGenerated.mockReturnValue(false);
  });

  it("creates a draft tournament with the participating class pool", async () => {
    const response = await POST(jsonRequest("POST", {
      name: "Spring Sports Gala",
      session: "Spring 2027",
      startDate: "2027-03-01",
      endDate: "2027-03-04",
      days: 4,
    }));
    const data = await response.json();

    expect(response.status).toBe(201);
    expect(data.tournament.name).toBe("Spring Sports Gala");
    expect(data.tournament.status).toBe("draft");
    expect(data.tournament.classes).toEqual(["shared", "current-only"]);
  });

  it("refuses to publish before a matching schedule has been generated", async () => {
    const response = await PUT(jsonRequest("PUT", { id: "current", status: "live" }));
    const data = await response.json();

    expect(response.status).toBe(409);
    expect(data.error).toMatch(/generate and validate/i);
    expect(mocks.getStoredMatchesAsync).toHaveBeenCalledWith(true);
    expect(mocks.updateTournamentConfig).not.toHaveBeenCalled();
  });

  it("rejects sport class selections that are not in the main class pool", async () => {
    const response = await PUT(jsonRequest("PUT", {
      id: "current",
      sports: [{
        sportId: "cricket",
        name: "Cricket",
        maleEnabled: true,
        femaleEnabled: false,
        matchDurationMinutes: 40,
        bufferMinutes: 5,
        venues: { male: [{ id: "ground-a", name: "Ground A" }], female: [] },
        classIds: { male: ["shared", "outside-pool"] },
      }],
    }));
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toMatch(/main class pool/i);
    expect(mocks.updateTournament).not.toHaveBeenCalled();
  });

  it("saves per-sport gender class pools selected from the main class pool", async () => {
    const classIds = { male: ["shared", "current-only"], female: ["shared"] };
    const response = await PUT(jsonRequest("PUT", {
      id: "current",
      sports: [{
        sportId: "cricket",
        name: "Cricket",
        maleEnabled: true,
        femaleEnabled: false,
        matchDurationMinutes: 40,
        bufferMinutes: 5,
        venues: { male: [{ id: "ground-a", name: "Ground A" }], female: [] },
        classIds,
      }],
    }));
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.tournament.sports[0].classIds).toEqual(classIds);
  });

  it("saves separate daily badminton time blocks for women and men", async () => {
    const genderDayTimings = {
      female: [{ day: 1, startMinutes: 840, endMinutes: 900 }],
      male: [{ day: 1, startMinutes: 900, endMinutes: 960 }],
    };
    const response = await PUT(jsonRequest("PUT", {
      id: "current",
      sports: [{
        sportId: "badminton",
        name: "Badminton",
        maleEnabled: true,
        femaleEnabled: true,
        matchDurationMinutes: 20,
        bufferMinutes: 5,
        venues: {
          male: [{ id: "court-1", name: "Court 1" }, { id: "court-2", name: "Court 2" }],
          female: [{ id: "court-1", name: "Court 1" }, { id: "court-2", name: "Court 2" }],
        },
        dayTimings: [{ day: 1, startMinutes: 840, endMinutes: 960 }],
        genderDayTimings,
      }],
    }));
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.tournament.sports[0].genderDayTimings).toEqual(genderDayTimings);
  });

  it("deletes only class reps whose participating class is not shared", async () => {
    const response = await DELETE(jsonRequest("DELETE", { id: "archived-draft" }));
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.success).toBe(true);
    expect(mocks.deleteClassRepsForClasses).toHaveBeenCalledWith(new Set(["orphan"]));
    expect(mocks.invalidateStoredSchedule).not.toHaveBeenCalled();
    expect(mocks.tournaments.map((item) => item.id)).toEqual(["current"]);
  });

  it("clears the active schedule and selects a replacement when deleting current", async () => {
    const response = await DELETE(jsonRequest("DELETE", { id: "current" }));
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(mocks.invalidateStoredSchedule).toHaveBeenCalledOnce();
    expect(mocks.setTournamentStatus).toHaveBeenCalledWith("archived-draft", "registration");
    expect(data.config.id).toBe("archived-draft");
    expect(data.config.status).toBe("upcoming");
  });
});
