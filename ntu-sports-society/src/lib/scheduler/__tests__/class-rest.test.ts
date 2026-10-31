import { describe, it, expect } from "vitest";
import { buildTournamentScheduleConfig } from "../tournament-config";
import { buildTournamentDraw } from "../tournament-draw";
import { abs, isVenueFree } from "../constraints";
import { getDefaultSportsConfig } from "@/lib/tournament-store";
import classPoolData from "@/data/class-pool-store.json";
import type { Match, Tournament } from "@/lib/types";

describe("Rest gap feasibility experiment", () => {
  it("tests smart placement with class-level 60m rest and TT/Badminton >= 1pm", () => {
    const classIds = classPoolData.map((c) => c.id);
    const tournament: Tournament = {
      id: "tourn-2026",
      name: "NTU DCS Annual Sports Gala 2026",
      session: "Fall 2026",
      status: "draft",
      days: 6,
      startDate: "2026-10-20",
      dayTimings: Array.from({ length: 6 }, (_, index) => ({
        day: index + 1,
        startMinutes: 600, // 10:00
        endMinutes: 980,   // 16:20
      })),
      sports: getDefaultSportsConfig(),
      classes: classIds,
      announcementText: "",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const { settings, sports } = buildTournamentScheduleConfig(tournament);
    settings.sportMinStartTime = { tabletennis: 780, badminton: 780 };
    const matches = buildTournamentDraw(tournament, sports, 2026);

    const sportsMap = new Map(sports.map((s) => [s.id, s]));
    const byVenue = new Map<string, Match[]>();
    const byClass = new Map<string, Match[]>();
    const byTeam = new Map<string, Match[]>();
    const byId = new Map(matches.map((m) => [m.id, m]));

    function isRestOk(list: Match[], day: number, start: number, end: number, minRest = 60): boolean {
      const s1 = abs(day, start);
      const e1 = abs(day, end);
      for (const o of list) {
        if (!o.venueId || o.day !== day) continue;
        const s2 = abs(o.day, o.start);
        const e2 = abs(o.day, o.end);
        if (!(s1 >= e2 + minRest || e1 + minRest <= s2)) {
          return false;
        }
      }
      return true;
    }

    function feederEnd(m: Match): number {
      let e = 0;
      for (const f of m.feeders) {
        if ("match" in f) {
          const fm = byId.get(f.match);
          if (fm && fm.venueId) {
            e = Math.max(e, abs(fm.day, fm.end) + 60);
          }
        }
      }
      return e;
    }

    const order = [...matches].sort(
      (a, b) => a.round - b.round || a.sportId.localeCompare(b.sportId) || a.index - b.index
    );

    let placedCount = 0;
    const finalDay = 6;

    for (const m of order) {
      const sport = sportsMap.get(m.sportId)!;
      const pool = sport.venues[m.gender] || [];
      const notBefore = feederEnd(m);
      const isFinal = m.round === m.rounds - 1;
      const minDay = isFinal ? finalDay : 1;
      const maxDay = isFinal ? finalDay : finalDay - 1;

      const mTeams = [m.home, m.away].filter(Boolean) as string[];
      const mClasses = mTeams.map((t) => t.replace(/-[mf]$/, ""));

      let found = false;
      const minSportStart = settings.sportMinStartTime?.[m.sportId] ?? 0;

      for (let day = minDay; day <= maxDay; day++) {
        const window = settings.dayWindows![day - 1];
        const windowStart = Math.max(window.start, minSportStart);

        for (let start = windowStart; start + sport.minutes <= window.end; start += 5) {
          const end = start + sport.minutes;
          if (abs(day, start) < notBefore) continue;

          let teamOk = true;
          for (const t of mTeams) {
            if (!isRestOk(byTeam.get(t) ?? [], day, start, end, 60)) {
              teamOk = false;
              break;
            }
          }
          if (!teamOk) continue;

          let classOk = true;
          for (const c of mClasses) {
            if (!isRestOk(byClass.get(c) ?? [], day, start, end, 60)) {
              classOk = false;
              break;
            }
          }
          if (!classOk) continue;

          for (const venue of pool) {
            const vMatches = byVenue.get(venue.id) ?? [];
            if (isVenueFree(venue.id, m, day, start, end, vMatches, sportsMap)) {
              m.day = day;
              m.start = start;
              m.end = end;
              m.venueId = venue.id;

              vMatches.push(m);
              byVenue.set(venue.id, vMatches);

              for (const t of mTeams) {
                const tList = byTeam.get(t) ?? [];
                tList.push(m);
                byTeam.set(t, tList);
              }
              for (const c of mClasses) {
                const cList = byClass.get(c) ?? [];
                cList.push(m);
                byClass.set(c, cList);
              }

              found = true;
              placedCount++;
              break;
            }
          }
          if (found) break;
        }
        if (found) break;
      }

      if (!found) {
        console.log(`Failed to place match ${m.id} (${m.sportId} round ${m.round})`);
      }
    }

    expect(placedCount).toBe(matches.length);

    const perDay: Record<number, number> = {};
    matches.forEach((m) => {
      perDay[m.day] = (perDay[m.day] || 0) + 1;
    });
    console.log("Matches per day:", perDay);

    // Verify 0 class clashes < 60 min across the entire schedule:
    let clashes = 0;
    for (const ms of byClass.values()) {
      ms.sort((a, b) => a.day * 1440 + a.start - (b.day * 1440 + b.start));
      for (let i = 1; i < ms.length; i++) {
        const prev = ms[i - 1];
        const curr = ms[i];
        if (prev.day === curr.day) {
          const gap = curr.start - prev.end;
          if (gap < 60) {
            clashes++;
          }
        }
      }
    }
    console.log("Class clashes with < 60m rest:", clashes);
    expect(clashes).toBe(0);

    // Verify Table Tennis and Badminton start >= 1:00 PM (780 min):
    const ttBadBefore1pm = matches.filter(
      (m) => (m.sportId === "badminton" || m.sportId === "tabletennis") && m.start < 780
    );
    expect(ttBadBefore1pm).toHaveLength(0);
  });
});
