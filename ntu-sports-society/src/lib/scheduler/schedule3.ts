import type {
  ClassPoolEntry,
  Gender,
  Match,
  Tournament,
  TournamentSport,
  Venue,
} from "../types";
import pdfParse from "pdf-parse/lib/pdf-parse.js";

export interface Schedule3ImportResult {
  matches: Match[];
  matchDurationMinutes: number;
  slotMinutes: number;
  tournamentDays: number;
  sourceText: string;
}

function parseClock(value: string): number | null {
  const match = value.trim().match(/^(\d{1,2}):(\d{2})\s*([AP]M)$/i);
  if (!match) return null;
  let hour = Number(match[1]) % 12;
  if (/PM/i.test(match[3])) hour += 12;
  return hour * 60 + Number(match[2]);
}

function normalizeTeamLabel(value: string): string {
  return value
    .toLowerCase()
    .replace(/\b(?:1st|2nd|3rd|4th|5th|6th|7th|8th|9th|10th)\b/g, " ")
    .replace(/[^a-z0-9]/g, "");
}

function teamAliases(entry: ClassPoolEntry): string[] {
  const program = entry.program.toUpperCase();
  const aliases = new Set<string>([
    normalizeTeamLabel(entry.name),
    normalizeTeamLabel(`${entry.program}${entry.section}${entry.semester}`),
  ]);

  const programAlias =
    program === "BSCS" ? "CS" :
    program === "BSCET" ? "CET" :
    program;

  if (entry.section) {
    aliases.add(normalizeTeamLabel(`${programAlias}-${entry.section} ${entry.semester}`));
    aliases.add(normalizeTeamLabel(`${programAlias}${entry.section} ${entry.semester}`));
  } else {
    aliases.add(normalizeTeamLabel(`${programAlias} ${entry.semester}`));
  }
  return [...aliases];
}

export function resolveTeamId(
  label: string,
  classPool: ClassPoolEntry[],
  gender: Gender
): string | null {
  const normalized = normalizeTeamLabel(label);
  if (!normalized) return null;

  for (const entry of classPool) {
    if (teamAliases(entry).some((alias) => alias && normalized === alias)) {
      return `${entry.id}-${gender === "male" ? "m" : "f"}`;
    }
  }

  const pdfMatch = label.match(
    /^((?:BSCS|CS|SE|AI|CET|BSCET))(?:[- ]*([A-Z]))?\s*(\d+)(?:st|nd|rd|th)?$/i
  );
  if (pdfMatch) {
    const program = pdfMatch[1].toUpperCase();
    const section = pdfMatch[2]?.toUpperCase() ?? "";
    const semester = Number(pdfMatch[3]);
    const entry = classPool.find((candidate) =>
      candidate.semester === semester &&
      candidate.section.toUpperCase() === section &&
      (
        candidate.program.toUpperCase() === program ||
        (program === "CS" && candidate.program.toUpperCase() === "BSCS") ||
        (program === "CET" && candidate.program.toUpperCase() === "BSCET")
      )
    );
    if (entry) return `${entry.id}-${gender === "male" ? "m" : "f"}`;
  }
  return null;
}

function parseReference(label: string): { matchNumber: number; outcome: "winner" | "loser" } | null {
  const match = label.match(/(Winner|Loser)\s+of\s+Match\s*(\d+)/i);
  return match
    ? {
      matchNumber: Number(match[2]),
      outcome: match[1].toLowerCase() === "loser" ? "loser" : "winner",
    }
    : null;
}

export async function parseSchedule3Pdf(
  bytes: Buffer,
  sportId: string,
  gender: Gender,
  classPool: ClassPoolEntry[],
  sport: TournamentSport
): Promise<Schedule3ImportResult> {
  let text = "";
  try {
    const result = await pdfParse(bytes);
    text = result.text;
  } catch (error) {
    throw new Error(
      `PDF parser runtime error: ${error instanceof Error ? error.message : String(error)}`
    );
  }

  const durationMatch = text.match(/Match\s*=\s*(\d+)\s*min/i);
  const slotMatch = text.match(/Slot\s*=\s*(\d+)\s*min/i);
  const matchDurationMinutes = durationMatch ? Number(durationMatch[1]) : sport.matchDurationMinutes;
  const slotMinutes = slotMatch ? Number(slotMatch[1]) : matchDurationMinutes + sport.bufferMinutes;
  const dayMatchCount = [...text.matchAll(/(?:^|\n)Day\s+(\d+)/gi)];
  const tournamentDays = dayMatchCount.length > 0
    ? Math.max(...dayMatchCount.map((match) => Number(match[1])))
    : 1;

  const rawMatches: Array<{
    pdfMatchNumber: number;
    day: number;
    start: number;
    stage: string;
    leftLabel: string;
    rightLabel: string;
    leftReferenceText: string;
  }> = [];

  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  let currentDay = 1;
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const line = lines[lineIndex];
    const day = line.match(/^Day\s+(\d+)/i);
    if (day) {
      currentDay = Number(day[1]);
      continue;
    }
    const clockMatch = line.match(/(\d{1,2}:\d{2}\s*(?:AM|PM))/i);
    if (!clockMatch || clockMatch.index === undefined) continue;
    const pdfMatchNumber = rawMatches.length + 1;
    const start = parseClock(clockMatch[1].replace(/\s+/g, " ").trim());
    if (!Number.isInteger(pdfMatchNumber) || pdfMatchNumber < 1 || start === null) continue;

    let remainder = line.slice(clockMatch.index + clockMatch[0].length).replace(/\s+/g, " ").trim();
    if (!remainder.includes(" vs ") && lineIndex + 1 < lines.length) {
      for (
        let nextIndex = lineIndex + 1;
        nextIndex < lines.length &&
          !/^Day\s+\d/i.test(lines[nextIndex]) &&
          !/^(\d{1,3}?)(\d{1,2}:\d{2}\s*(?:AM|PM))/i.test(lines[nextIndex]);
        nextIndex++
      ) {
        remainder = `${remainder} ${lines[nextIndex].trim()}`.trim();
        lineIndex = nextIndex;
      }
    }
    const versus = remainder.match(/\s+vs\s+/i);
    if (!versus || versus.index === undefined) continue;

    let leftLabel = remainder.slice(0, versus.index).trim();
    const rightLabel = remainder.slice(versus.index + versus[0].length).trim();
    let stage = "";

    const directTeamMatch = leftLabel.match(
      /((?:BSCS|CS|SE|AI|CET|BSCET)(?:[- ]*[A-Z])?\s*\d+(?:st|nd|rd|th)?)/i
    );
    if (directTeamMatch) {
      const teamStart = directTeamMatch.index ?? 0;
      stage = leftLabel.slice(0, teamStart).trim();
      leftLabel = directTeamMatch[0].trim();
    } else {
      const winnerLoserMatch = leftLabel.match(
        /(Winner|Loser)\s+of\s+Match\s*\d+/i
      );
      if (winnerLoserMatch) {
        const refStart = winnerLoserMatch.index ?? 0;
        stage = leftLabel.slice(0, refStart).trim();
        leftLabel = leftLabel.slice(refStart).trim();
      }
    }

    rawMatches.push({
      pdfMatchNumber,
      day: currentDay,
      start,
      stage,
      leftLabel,
      rightLabel,
      leftReferenceText: leftLabel,
    });
  }

  if (rawMatches.length === 0) {
    const genericRowPattern =
      /(\d{1,2}:\d{2}\s*(?:AM|PM))\s*(.+?)\s+(?:vs\.?|versus)\s+(.+?)(?=\n|$)/gi;
    let genericMatch: RegExpExecArray | null;
    while ((genericMatch = genericRowPattern.exec(text)) !== null) {
      const start = parseClock(genericMatch[1].replace(/\s+/g, " ").trim());
      if (start === null) continue;
      const beforeMatch = text.slice(0, genericMatch.index);
      const dayMatches = [...beforeMatch.matchAll(/(?:^|\r?\n)Day\s+(\d+)/gi)];
      const day = dayMatches.length > 0
        ? Number(dayMatches[dayMatches.length - 1][1])
        : 1;
      rawMatches.push({
        pdfMatchNumber: rawMatches.length + 1,
        day,
        start,
        stage: "Imported fixture",
        leftLabel: genericMatch[2].trim(),
        rightLabel: genericMatch[3].trim(),
        leftReferenceText: genericMatch[2].trim(),
      });
    }
  }

  if (rawMatches.length === 0) {
    throw new Error(
      "No match rows could be read from the uploaded PDF. Use a text-based PDF containing match time and team 1 vs team 2 rows."
    );
  }

  const venue: Venue = sport.venues[gender][0];
  if (!venue) {
    throw new Error(`Configure at least one ${gender} venue for ${sport.name}.`);
  }

  const matches: Match[] = rawMatches.map((row) => {
    const leftTeam = resolveTeamId(row.leftLabel, classPool, gender);
    const rightTeam = resolveTeamId(row.rightLabel, classPool, gender);
    const leftRef = parseReference(row.leftLabel);
    const rightRef = parseReference(row.rightLabel);
    const leftFeed = leftTeam
      ? { team: leftTeam }
      : leftRef
        ? { match: `custom-${sportId}-${gender}-m${leftRef.matchNumber}`, outcome: leftRef.outcome }
        : { team: "" };
    const rightFeed = rightTeam
      ? { team: rightTeam }
      : rightRef
        ? { match: `custom-${sportId}-${gender}-m${rightRef.matchNumber}`, outcome: rightRef.outcome }
        : { team: "" };

    return {
      id: `custom-${sportId}-${gender}-m${row.pdfMatchNumber}`,
      sportId,
      gender,
      round: 0,
      rounds: 1,
      roundName: row.stage || `Match ${row.pdfMatchNumber}`,
      index: row.pdfMatchNumber - 1,
      feeders: [leftFeed, rightFeed],
      home: leftTeam,
      away: rightTeam,
      venueId: venue.id,
      day: row.day,
      start: row.start,
      end: row.start + matchDurationMinutes,
      status: "scheduled",
      winner: null,
      provisional: false,
    };
  });

  return {
    matches,
    matchDurationMinutes,
    slotMinutes,
    tournamentDays,
    sourceText: text,
  };
}

export function validateSchedule3(
  matches: Match[],
  tournament: Tournament,
  sports: TournamentSport[]
): string[] {
  void sports;
  const errors: string[] = [];
  const abs = (match: Match) => (match.day - 1) * 1440 + match.start;
  const endAbs = (match: Match) => (match.day - 1) * 1440 + match.end;

  for (const match of matches) {
    if (match.day < 1 || match.day > tournament.days) {
      errors.push(`${match.id} is outside the tournament days.`);
      continue;
    }
  }

  const sorted = [...matches].sort((a, b) => abs(a) - abs(b));
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) {
      const first = sorted[i];
      const second = sorted[j];
      if (abs(second) >= endAbs(first) + 60) break;

      if (first.venueId === second.venueId && abs(second) < endAbs(first)) {
        errors.push(`Venue ${first.venueId} is double-booked by ${first.id} and ${second.id}.`);
      }

      const teams = new Set(
        [first.home, first.away, second.home, second.away].filter(
          (team): team is string => Boolean(team)
        )
      );
      for (const team of teams) {
        const inFirst = first.home === team || first.away === team;
        const inSecond = second.home === team || second.away === team;
        if (inFirst && inSecond) {
          const gap =
            abs(second) >= endAbs(first)
              ? abs(second) - endAbs(first)
              : abs(first) >= endAbs(second)
                ? abs(first) - endAbs(second)
                : -1;
          if (gap < 60) {
            errors.push(
              gap < 0
                ? `Team ${team} has overlapping matches ${first.id} and ${second.id}.`
                : `Team ${team} has only ${gap}m rest between ${first.id} and ${second.id} (minimum 60m).`
            );
          }
        }
      }

      const firstClasses = [
        first.home,
        first.away,
      ].filter((team): team is string => Boolean(team)).map((team) => team.replace(/-[mf]$/, ""));
      const secondClasses = [
        second.home,
        second.away,
      ].filter((team): team is string => Boolean(team)).map((team) => team.replace(/-[mf]$/, ""));
      for (const classId of firstClasses) {
        if (!secondClasses.includes(classId) || first.gender === second.gender) continue;
        const gap =
          abs(second) >= endAbs(first)
            ? abs(second) - endAbs(first)
            : abs(first) >= endAbs(second)
              ? abs(first) - endAbs(second)
              : -1;
        if (gap < 60) {
          errors.push(
            `Class ${classId} has conflicting male/female matches ${first.id} and ${second.id}.`
          );
        }
      }
    }
  }
  return [...new Set(errors)];
}

