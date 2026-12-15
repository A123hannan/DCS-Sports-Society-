import { afterEach, describe, expect, it, vi } from "vitest";
import fs from "fs";
import * as supabaseStore from "../supabase-store";
import {
  addChampionAsync,
  deleteChampionAsync,
  loadPortalContentAsync,
} from "../content-store";
import { getChampionsAsync } from "../portal-data";

describe("Champions persistence and photo sanitization", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("adds a champion without a photo as undefined and deletes cleanly", async () => {
    const initial = await loadPortalContentAsync(true);
    const snapshot = JSON.stringify(initial);

    vi.spyOn(fs, "writeFileSync").mockImplementation(() => {});
    vi.spyOn(supabaseStore, "syncPortalContentToSupabase").mockResolvedValue(true);
    vi.spyOn(supabaseStore, "fetchPortalContentFromSupabase").mockResolvedValue(null);

    const added = await addChampionAsync({
      year: 2026,
      sportId: "basketball",
      gender: "male",
      championClassId: "BSCET-24th",
      runnerUpClassId: "BSCS-23rd-A",
      scoreSummary: "Won by 4 points",
      photoUrl: "",
    });

    expect(added.photoUrl).toBeUndefined();

    const afterAdd = await getChampionsAsync();
    expect(
      afterAdd.some(
        (c) => c.championClassId === "BSCET-24th" && c.photoUrl === undefined
      )
    ).toBe(true);

    const deleted = await deleteChampionAsync(added.id);
    expect(deleted).toBe(true);

    const afterDelete = await getChampionsAsync();
    expect(afterDelete.some((c) => c.championClassId === "BSCET-24th")).toBe(
      false
    );

    // Restore original in-memory store
    vi.spyOn(supabaseStore, "fetchPortalContentFromSupabase").mockResolvedValue(
      JSON.parse(snapshot)
    );
    await loadPortalContentAsync(true);
  });

  it("throws when neither local disk nor Supabase can persist changes", async () => {
    vi.spyOn(fs, "writeFileSync").mockImplementation(() => {
      throw new Error("EROFS: read-only file system");
    });
    vi.spyOn(supabaseStore, "syncPortalContentToSupabase").mockResolvedValue(false);
    vi.spyOn(supabaseStore, "fetchPortalContentFromSupabase").mockResolvedValue(null);

    await expect(
      addChampionAsync({
        year: 2026,
        sportId: "cricket",
        gender: "male",
        championClassId: "BSCS-5A",
      })
    ).rejects.toThrow(/Supabase database is unreachable/i);
  });
});
