import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "fs";

const mocks = vi.hoisted(() => ({
  fetchClassRepsFromSupabase: vi.fn(),
  syncClassRepsToSupabase: vi.fn(),
  fetchHeadsFromSupabase: vi.fn(),
  syncHeadsToSupabase: vi.fn(),
  fetchUmpiresFromSupabase: vi.fn(),
  syncUmpiresToSupabase: vi.fn(),
  fetchSquadOverridesFromSupabase: vi.fn(),
  syncSquadOverridesToSupabase: vi.fn(),
}));

vi.mock("@/lib/supabase-store", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/supabase-store")>();
  return {
    ...actual,
    fetchClassRepsFromSupabase: mocks.fetchClassRepsFromSupabase,
    syncClassRepsToSupabase: mocks.syncClassRepsToSupabase,
    fetchHeadsFromSupabase: mocks.fetchHeadsFromSupabase,
    syncHeadsToSupabase: mocks.syncHeadsToSupabase,
    fetchUmpiresFromSupabase: mocks.fetchUmpiresFromSupabase,
    syncUmpiresToSupabase: mocks.syncUmpiresToSupabase,
    fetchSquadOverridesFromSupabase: mocks.fetchSquadOverridesFromSupabase,
    syncSquadOverridesToSupabase: mocks.syncSquadOverridesToSupabase,
  };
});

import {
  createClassRepAsync,
  deleteClassRepAsync,
  getClassRepsAsync,
} from "../class-reps-store";
import { createHeadAsync, deleteHeadAsync, getAllHeadsAsync } from "../heads-store";
import { addUmpire, deleteUmpireAsync, getAllUmpiresAsync } from "../umpires-store";
import { addOrUpdateSquadAsync, deleteSquadAsync, getSquadAsync } from "../squad-store";
import { PersistenceUnavailableError } from "../content-store";

function mockReadOnlyFs() {
  return vi.spyOn(fs, "writeFileSync").mockImplementation(() => {
    const err = new Error("EROFS: read-only file system");
    (err as NodeJS.ErrnoException).code = "EROFS";
    throw err;
  });
}

describe("production read-only filesystem (EROFS) + Supabase persistence", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.fetchClassRepsFromSupabase.mockResolvedValue([]);
    mocks.syncClassRepsToSupabase.mockResolvedValue(true);
    mocks.fetchHeadsFromSupabase.mockResolvedValue([]);
    mocks.syncHeadsToSupabase.mockResolvedValue(true);
    mocks.fetchUmpiresFromSupabase.mockResolvedValue([]);
    mocks.syncUmpiresToSupabase.mockResolvedValue(true);
    mocks.fetchSquadOverridesFromSupabase.mockResolvedValue({
      squads: {},
      deletedSquadKeys: [],
    });
    mocks.syncSquadOverridesToSupabase.mockResolvedValue(true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("creates and deletes class reps via Supabase when disk is read-only", async () => {
    mockReadOnlyFs();
    const rep = await createClassRepAsync({
      name: "Abdullah Ali",
      classId: "bscs-3c",
      sportIds: ["cricket", "football"],
    });

    expect(rep.name).toBe("Abdullah Ali");
    expect(mocks.syncClassRepsToSupabase).toHaveBeenCalledWith([rep]);
    expect((await getClassRepsAsync()).some((r) => r.id === rep.id)).toBe(true);

    mocks.fetchClassRepsFromSupabase.mockResolvedValueOnce([rep]);
    expect(await deleteClassRepAsync(rep.id)).toBe(true);
    expect(mocks.syncClassRepsToSupabase).toHaveBeenLastCalledWith([]);
  });

  it("creates and deletes sports heads via Supabase when disk is read-only", async () => {
    mockReadOnlyFs();
    const { head } = await createHeadAsync({
      name: "Test Head",
      sportId: "cricket",
      designation: "Head",
      image: "https://cdn.example/head.jpg",
      phone: "+92 300 1234567",
      contactEmail: "head@example.com",
    });

    expect(mocks.syncHeadsToSupabase).toHaveBeenCalledWith([head]);
    expect((await getAllHeadsAsync()).some((h) => h.id === head.id)).toBe(true);

    mocks.fetchHeadsFromSupabase.mockResolvedValueOnce([head]);
    expect(await deleteHeadAsync(head.id)).toBe(true);
  });

  it("creates and deletes umpires via Supabase when disk is read-only", async () => {
    mockReadOnlyFs();
    const umpire = await addUmpire({
      name: "Test Umpire",
      specialtySport: "Cricket",
    });

    expect(mocks.syncUmpiresToSupabase).toHaveBeenCalledWith([umpire]);
    expect((await getAllUmpiresAsync()).some((u) => u.id === umpire.id)).toBe(true);

    mocks.fetchUmpiresFromSupabase.mockResolvedValueOnce([umpire]);
    expect(await deleteUmpireAsync(umpire.id)).toBe(true);
  });

  it("saves and deletes squads via Supabase when disk is read-only", async () => {
    mockReadOnlyFs();
    const squad = await addOrUpdateSquadAsync({
      teamId: "bscs-3c-m",
      sportId: "cricket",
      captain: "Abdullah",
      players: [{ name: "Player 1", rollNo: "CS-101" }],
    });

    expect(mocks.syncSquadOverridesToSupabase).toHaveBeenCalled();
    expect(await getSquadAsync("bscs-3c-m", "cricket")).toMatchObject({
      captain: squad.captain,
    });

    mocks.fetchSquadOverridesFromSupabase.mockResolvedValueOnce({
      squads: { "bscs-3c-m_cricket": squad },
      deletedSquadKeys: [],
    });
    expect(await deleteSquadAsync("bscs-3c-m", "cricket")).toBe(true);
  });

  it("throws PersistenceUnavailableError when both disk and Supabase fail", async () => {
    mockReadOnlyFs();
    mocks.syncClassRepsToSupabase.mockResolvedValue(false);

    await expect(
      createClassRepAsync({
        name: "Blocked Rep",
        classId: "bscs-3c",
        sportIds: ["cricket"],
      })
    ).rejects.toBeInstanceOf(PersistenceUnavailableError);
  });
});
