import type { Gender, Settings, Sport } from "../types";

export interface FeasibilityReport {
  feasible: boolean;
  totalMatchMinutes: number;
  totalCapacityMinutes: number;
  sportCapacity: Record<
    string,
    {
      matchesCount: number;
      neededMinutes: number;
      availableMinutes: number;
      feasible: boolean;
    }
  >;
  longestChainRounds: number;
  notes: string[];
}

export function checkFeasibility(
  sports: Sport[],
  teamCountPerGender: number,
  settings: Settings
): FeasibilityReport {
  const dayWindow = settings.dayEnd - settings.dayStart;
  const days = settings.days;
  const totalCapacityPerVenue = dayWindow * days;

  let totalMatchMinutes = 0;
  let totalCapacityMinutes = 0;
  const sportCapacity: FeasibilityReport["sportCapacity"] = {};
  const notes: string[] = [];
  let overallFeasible = true;

  const genders: Gender[] = ["male", "female"];

  // Size of bracket
  let size = 1;
  while (size < teamCountPerGender) size *= 2;
  const rounds = Math.round(Math.log2(size));

  for (const sport of sports) {
    const matchCountPerGender = teamCountPerGender - 1;
    const matchDurationWithBuffer = sport.minutes + sport.buffer;
    const needed = matchCountPerGender * matchDurationWithBuffer * 2; // both genders

    // Venue capacity
    let available = 0;
    const venueIds = new Set<string>();
    for (const g of genders) {
      for (const v of sport.venues[g] || []) {
        venueIds.add(v.id);
      }
    }
    available = venueIds.size * totalCapacityPerVenue;

    totalMatchMinutes += needed;
    totalCapacityMinutes += available;

    const sportOk = available >= needed;
    if (!sportOk) {
      overallFeasible = false;
      notes.push(
        `Sport ${sport.name} requires ${needed} min across venues, but only ${available} min is available.`
      );
    }

    sportCapacity[sport.id] = {
      matchesCount: matchCountPerGender * 2,
      neededMinutes: needed,
      availableMinutes: available,
      feasible: sportOk,
    };
  }

  if (rounds > days) {
    notes.push(
      `Longest bracket has ${rounds} rounds, which exceeds planned tournament duration of ${days} days.`
    );
  }

  return {
    feasible: overallFeasible,
    totalMatchMinutes,
    totalCapacityMinutes,
    sportCapacity,
    longestChainRounds: rounds,
    notes,
  };
}
