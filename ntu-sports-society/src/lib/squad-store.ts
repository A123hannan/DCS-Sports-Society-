import fs from "fs";
import path from "path";
import squadsJson from "@/data/squads.json";
import type { Squad, SquadPlayer } from "@/lib/types";

const SQUADS_OVERRIDE_PATH = path.join(process.cwd(), "src", "data", "squads-override.json");

interface SquadOverrides {
  squads: Record<string, Squad>; // key: `${teamId}_${sportId}`
  deletedSquadKeys: string[];
}

function loadOverrides(): SquadOverrides {
  try {
    if (fs.existsSync(SQUADS_OVERRIDE_PATH)) {
      const raw = fs.readFileSync(SQUADS_OVERRIDE_PATH, "utf-8");
      return JSON.parse(raw);
    }
  } catch (err) {
    console.error("Error reading squads override file:", err);
  }
  return { squads: {}, deletedSquadKeys: [] };
}

function saveOverrides(data: SquadOverrides) {
  try {
    fs.writeFileSync(SQUADS_OVERRIDE_PATH, JSON.stringify(data, null, 2), "utf-8");
  } catch (err) {
    console.error("Error saving squads override file:", err);
  }
}

export function getAllSquads(): Squad[] {
  const overrides = loadOverrides();
  const deletedSet = new Set(overrides.deletedSquadKeys || []);

  const squadMap = new Map<string, Squad>();

  // Base squads from squads.json
  for (const s of squadsJson as Squad[]) {
    const key = `${s.teamId}_${s.sportId}`;
    if (!deletedSet.has(key)) {
      squadMap.set(key, s);
    }
  }

  // Overlay overrides / newly created squads
  for (const [key, squad] of Object.entries(overrides.squads || {})) {
    if (!deletedSet.has(key)) {
      squadMap.set(key, squad);
    }
  }

  return Array.from(squadMap.values());
}

export function getSquad(teamId: string, sportId: string): Squad | null {
  const all = getAllSquads();
  return all.find((s) => s.teamId === teamId && s.sportId === sportId) || null;
}

export function addOrUpdateSquad(squad: Squad): Squad {
  const overrides = loadOverrides();
  const key = `${squad.teamId}_${squad.sportId}`;

  // Unmark from deleted if it was previously deleted
  overrides.deletedSquadKeys = (overrides.deletedSquadKeys || []).filter((k) => k !== key);
  overrides.squads[key] = squad;
  saveOverrides(overrides);
  return squad;
}

export function deleteSquad(teamId: string, sportId: string): boolean {
  const overrides = loadOverrides();
  const key = `${teamId}_${sportId}`;

  if (!overrides.deletedSquadKeys) {
    overrides.deletedSquadKeys = [];
  }
  if (!overrides.deletedSquadKeys.includes(key)) {
    overrides.deletedSquadKeys.push(key);
  }
  delete overrides.squads[key];
  saveOverrides(overrides);
  return true;
}

export function addPlayerToSquad(
  teamId: string,
  sportId: string,
  player: SquadPlayer
): Squad {
  let squad = getSquad(teamId, sportId);
  if (!squad) {
    squad = {
      teamId,
      sportId,
      captain: player.name,
      players: [player],
    };
  } else {
    // Check if player with same roll number already exists
    const exists = squad.players.some((p) => p.rollNo.toLowerCase() === player.rollNo.toLowerCase());
    if (!exists) {
      squad = {
        ...squad,
        players: [...squad.players, player],
      };
    }
  }

  return addOrUpdateSquad(squad);
}

export function removePlayerFromSquad(
  teamId: string,
  sportId: string,
  playerRollNoOrName: string
): Squad | null {
  const squad = getSquad(teamId, sportId);
  if (!squad) return null;

  const target = playerRollNoOrName.toLowerCase().trim();
  const updatedPlayers = squad.players.filter(
    (p) =>
      p.rollNo.toLowerCase().trim() !== target &&
      p.name.toLowerCase().trim() !== target
  );

  const updatedSquad: Squad = {
    ...squad,
    players: updatedPlayers,
  };

  return addOrUpdateSquad(updatedSquad);
}
