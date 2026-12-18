import fs from "fs";
import path from "path";
import { getSquads } from "@/lib/data";
import type { Squad, SquadPlayer } from "@/lib/types";
import { PersistenceUnavailableError } from "./content-store";
import {
  fetchSquadOverridesFromSupabase,
  syncSquadOverridesToSupabase,
  type SquadOverridesPayload,
} from "./supabase-store";

const SQUADS_OVERRIDE_PATH = path.join(process.cwd(), "src", "data", "squads-override.json");
const SQUADS_REMOTE_TTL_MS = 3000;

let inMemoryOverrides: SquadOverridesPayload | null = null;
let lastRemoteSquadsFetchAt = 0;
let inFlightSquadsFetch: Promise<SquadOverridesPayload> | null = null;

function readOverridesFromDisk(): SquadOverridesPayload {
  try {
    if (fs.existsSync(SQUADS_OVERRIDE_PATH)) {
      const raw = fs.readFileSync(SQUADS_OVERRIDE_PATH, "utf-8");
      const parsed = JSON.parse(raw) as Partial<SquadOverridesPayload>;
      return {
        squads: parsed.squads ?? {},
        deletedSquadKeys: parsed.deletedSquadKeys ?? [],
      };
    }
  } catch (err) {
    console.error("Error reading squads override file:", err);
  }
  return { squads: {}, deletedSquadKeys: [] };
}

function loadOverrides(): SquadOverridesPayload {
  if (inMemoryOverrides) return inMemoryOverrides;
  const local = readOverridesFromDisk();
  inMemoryOverrides = local;
  return local;
}

function writeOverridesToDisk(data: SquadOverridesPayload): boolean {
  try {
    fs.writeFileSync(SQUADS_OVERRIDE_PATH, JSON.stringify(data, null, 2), "utf-8");
    return true;
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    if (!errorMsg.includes("EROFS") && !errorMsg.includes("read-only")) {
      console.warn("Error saving squads override file:", errorMsg);
    }
    return false;
  }
}

function saveOverrides(data: SquadOverridesPayload) {
  inMemoryOverrides = data;
  lastRemoteSquadsFetchAt = Date.now();
  writeOverridesToDisk(data);
  syncSquadOverridesToSupabase(data).catch((err) => {
    console.warn("Could not sync squad overrides to Supabase:", err);
  });
}

async function saveOverridesAsync(data: SquadOverridesPayload): Promise<void> {
  inMemoryOverrides = data;
  lastRemoteSquadsFetchAt = Date.now();
  const localSaved = writeOverridesToDisk(data);
  const remoteSaved = await syncSquadOverridesToSupabase(data);
  if (!localSaved && !remoteSaved) {
    throw new PersistenceUnavailableError();
  }
}

async function loadOverridesAsync(forceRefresh = false): Promise<SquadOverridesPayload> {
  if (
    !forceRefresh &&
    inMemoryOverrides &&
    Date.now() - lastRemoteSquadsFetchAt < SQUADS_REMOTE_TTL_MS
  ) {
    return inMemoryOverrides;
  }
  if (!forceRefresh && inFlightSquadsFetch) {
    return inFlightSquadsFetch;
  }

  const fetchPromise = (async () => {
    try {
      const remote = await fetchSquadOverridesFromSupabase();
      lastRemoteSquadsFetchAt = Date.now();
      if (remote) {
        inMemoryOverrides = remote;
        return remote;
      }
      const local = readOverridesFromDisk();
      inMemoryOverrides = local;
      if (
        Object.keys(local.squads).length > 0 ||
        local.deletedSquadKeys.length > 0
      ) {
        syncSquadOverridesToSupabase(local).catch(() => {});
      }
      return local;
    } finally {
      if (!forceRefresh) {
        inFlightSquadsFetch = null;
      }
    }
  })();

  if (!forceRefresh) {
    inFlightSquadsFetch = fetchPromise;
  }
  return fetchPromise;
}

function mergeSquadsWithOverrides(overrides: SquadOverridesPayload): Squad[] {
  const deletedSet = new Set(overrides.deletedSquadKeys || []);
  const squadMap = new Map<string, Squad>();

  for (const s of getSquads()) {
    const key = `${s.teamId}_${s.sportId}`;
    if (!deletedSet.has(key)) {
      squadMap.set(key, s);
    }
  }

  for (const [key, squad] of Object.entries(overrides.squads || {})) {
    if (!deletedSet.has(key)) {
      squadMap.set(key, squad);
    }
  }

  return Array.from(squadMap.values());
}

export function getAllSquads(): Squad[] {
  return mergeSquadsWithOverrides(loadOverrides());
}

export async function getAllSquadsAsync(forceRefresh = false): Promise<Squad[]> {
  return mergeSquadsWithOverrides(await loadOverridesAsync(forceRefresh));
}

export function getSquad(teamId: string, sportId: string): Squad | null {
  const all = getAllSquads();
  return all.find((s) => s.teamId === teamId && s.sportId === sportId) || null;
}

export async function getSquadAsync(teamId: string, sportId: string): Promise<Squad | null> {
  const all = await getAllSquadsAsync();
  return all.find((s) => s.teamId === teamId && s.sportId === sportId) || null;
}

function applyUpsertSquad(overrides: SquadOverridesPayload, squad: Squad): SquadOverridesPayload {
  const key = `${squad.teamId}_${squad.sportId}`;
  return {
    squads: { ...overrides.squads, [key]: squad },
    deletedSquadKeys: (overrides.deletedSquadKeys || []).filter((k) => k !== key),
  };
}

export function addOrUpdateSquad(squad: Squad): Squad {
  const next = applyUpsertSquad(loadOverrides(), squad);
  saveOverrides(next);
  return squad;
}

export async function addOrUpdateSquadAsync(squad: Squad): Promise<Squad> {
  const next = applyUpsertSquad(await loadOverridesAsync(true), squad);
  await saveOverridesAsync(next);
  return squad;
}

function applyDeleteSquad(
  overrides: SquadOverridesPayload,
  teamId: string,
  sportId: string
): SquadOverridesPayload {
  const key = `${teamId}_${sportId}`;
  const deletedSquadKeys = [...(overrides.deletedSquadKeys || [])];
  if (!deletedSquadKeys.includes(key)) {
    deletedSquadKeys.push(key);
  }
  const squads = { ...overrides.squads };
  delete squads[key];
  return { squads, deletedSquadKeys };
}

export function deleteSquad(teamId: string, sportId: string): boolean {
  const next = applyDeleteSquad(loadOverrides(), teamId, sportId);
  saveOverrides(next);
  return true;
}

export async function deleteSquadAsync(teamId: string, sportId: string): Promise<boolean> {
  const next = applyDeleteSquad(await loadOverridesAsync(true), teamId, sportId);
  await saveOverridesAsync(next);
  return true;
}

function buildSquadWithAddedPlayer(
  existing: Squad | null,
  teamId: string,
  sportId: string,
  player: SquadPlayer
): Squad {
  if (!existing) {
    return {
      teamId,
      sportId,
      captain: player.name,
      players: [player],
    };
  }
  const exists = existing.players.some(
    (p) => p.rollNo.toLowerCase() === player.rollNo.toLowerCase()
  );
  if (exists) return existing;
  return {
    ...existing,
    players: [...existing.players, player],
  };
}

export function addPlayerToSquad(
  teamId: string,
  sportId: string,
  player: SquadPlayer
): Squad {
  const updated = buildSquadWithAddedPlayer(getSquad(teamId, sportId), teamId, sportId, player);
  return addOrUpdateSquad(updated);
}

export async function addPlayerToSquadAsync(
  teamId: string,
  sportId: string,
  player: SquadPlayer
): Promise<Squad> {
  const overrides = await loadOverridesAsync(true);
  const existing =
    mergeSquadsWithOverrides(overrides).find(
      (s) => s.teamId === teamId && s.sportId === sportId
    ) ?? null;
  const updated = buildSquadWithAddedPlayer(existing, teamId, sportId, player);
  await saveOverridesAsync(applyUpsertSquad(overrides, updated));
  return updated;
}

function buildSquadWithRemovedPlayer(
  squad: Squad,
  playerRollNoOrName: string
): Squad {
  const target = playerRollNoOrName.toLowerCase().trim();
  const updatedPlayers = squad.players.filter(
    (p) =>
      p.rollNo.toLowerCase().trim() !== target &&
      p.name.toLowerCase().trim() !== target
  );
  return {
    ...squad,
    players: updatedPlayers,
  };
}

export function removePlayerFromSquad(
  teamId: string,
  sportId: string,
  playerRollNoOrName: string
): Squad | null {
  const squad = getSquad(teamId, sportId);
  if (!squad) return null;
  return addOrUpdateSquad(buildSquadWithRemovedPlayer(squad, playerRollNoOrName));
}

export async function removePlayerFromSquadAsync(
  teamId: string,
  sportId: string,
  playerRollNoOrName: string
): Promise<Squad | null> {
  const overrides = await loadOverridesAsync(true);
  const squad =
    mergeSquadsWithOverrides(overrides).find(
      (s) => s.teamId === teamId && s.sportId === sportId
    ) ?? null;
  if (!squad) return null;
  const updated = buildSquadWithRemovedPlayer(squad, playerRollNoOrName);
  await saveOverridesAsync(applyUpsertSquad(overrides, updated));
  return updated;
}
