"use client";

import React, { Suspense, useEffect, useState, useMemo } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { getClasses, getSports } from "@/lib/data";
import { SportBadge } from "@/components/ui/SportBadge";
import { GenderTag } from "@/components/ui/GenderTag";
import { StatusPill } from "@/components/ui/StatusPill";
import { Chip, ChipRow } from "@/components/ui/Chip";
import { Card } from "@/components/ui/Card";
import { ResponsiveTable } from "@/components/ui/ResponsiveTable";
import { Spinner } from "@/components/ui/Spinner";
import { formatTime12Hour } from "@/lib/scheduler";
import { formatTournamentEventDate, getTournamentEventDates } from "@/lib/tournament-dates";
import type { Gender, Match } from "@/lib/types";

interface PublicTournamentSchedule {
  tournament: {
    id: string;
    name: string;
    status: "upcoming" | "live" | "completed";
    days: number;
    startDate: string;
  };
  classes?: Array<{ id: string; name: string }>;
  matches: Match[];
  error?: string;
}

function ScheduleContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const sports = getSports();
  const initialClasses = getClasses();
  const [classesList, setClassesList] = useState<Array<{ id: string; name: string }>>([]);
  const [allMatches, setAllMatches] = useState<Match[]>([]);

  const displayClasses = useMemo(() => {
    return classesList.length > 0 ? classesList : initialClasses;
  }, [classesList, initialClasses]);

  const classMap = useMemo(() => {
    return new Map(displayClasses.map((c) => [c.id, c.name]));
  }, [displayClasses]);
  const matchById = useMemo(
    () => new Map(allMatches.map((match) => [match.id, match])),
    [allMatches]
  );
  const getSlotLabel = (match: Match, side: 0 | 1) => {
    const teamId = side === 0 ? match.home : match.away;
    if (teamId) return classMap.get(teamId.replace(/-[mf]$/, "")) || teamId;
    const feeder = match.feeders[side];
    if (!feeder) return "TBD";
    if ("group" in feeder) {
      const suffix = feeder.group.split("-").pop()?.toUpperCase() || feeder.group;
      return suffix === "QUAL" ? `Qualifier #${feeder.rank}` : `Group ${suffix} #${feeder.rank}`;
    }
    if (!("match" in feeder)) return "TBD";
    const source = matchById.get(feeder.match);
    const roleLabel = feeder.outcome === "loser" ? "Loser" : "Winner";
    return source
      ? `${roleLabel} of ${source.roundName} Match ${source.index + 1}`
      : `${roleLabel} of previous match`;
  };

  // Filters from query params with defaults
  const currentDay = Number(searchParams.get("day") ?? "1");
  const currentGender = (searchParams.get("g") ?? "male") as Gender;
  const currentSport = searchParams.get("sport") ?? "all";
  const currentClass = searchParams.get("class") ?? "all";

  const [tournament, setTournament] = useState<PublicTournamentSchedule["tournament"] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [day, setDay] = useState(Number.isInteger(currentDay) && currentDay > 0 ? currentDay : 1);
  const [gender, setGender] = useState<Gender>(currentGender);
  const [sport, setSport] = useState(currentSport);
  const [selectedClass, setSelectedClass] = useState(currentClass);

  useEffect(() => {
    let cancelled = false;
    const loadSchedule = async () => {
      try {
        const response = await fetch("/api/schedule", { cache: "no-store" });
        const data = (await response.json()) as PublicTournamentSchedule;
        if (!response.ok) {
          throw new Error(data.error || "Could not load the tournament schedule.");
        }
        if (!data.tournament || !Array.isArray(data.matches)) {
          throw new Error("The schedule response was invalid.");
        }
        if (!cancelled) {
          setTournament(data.tournament);
          setAllMatches(data.matches);
          if (Array.isArray(data.classes) && data.classes.length > 0) {
            setClassesList(data.classes);
          }
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : "Could not load the tournament schedule.");
          setLoading(false);
        }
      }
    };
    void loadSchedule();
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadSchedule();
      }
    }, 5000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  const daysCount = tournament?.days ?? 0;
  const eventDates = tournament
    ? getTournamentEventDates(tournament.startDate, daysCount)
    : [];

  useEffect(() => {
    if (!tournament || (day >= 1 && day <= tournament.days)) return;
    setDay(1);
    const params = new URLSearchParams(searchParams.toString());
    params.set("day", "1");
    router.replace(`/schedule?${params.toString()}`, { scroll: false });
  }, [day, router, searchParams, tournament]);

  // Sports available for currently selected gender
  const availableSports = useMemo(() => {
    const sportIdsWithMatches = new Set(
      allMatches.filter((m) => m.gender === gender).map((m) => m.sportId)
    );
    if (sportIdsWithMatches.size === 0) return sports;
    return sports.filter((s) => sportIdsWithMatches.has(s.id));
  }, [allMatches, gender, sports]);

  const updateFilters = (newDay: number, newG: Gender, newSport: string, newClass: string) => {
    // If sport is not valid in the new gender category, reset to "all"
    let effectiveSport = newSport;
    if (newSport !== "all" && allMatches.length > 0) {
      const sportHasGenderMatches = allMatches.some(
        (m) => m.gender === newG && m.sportId === newSport
      );
      if (!sportHasGenderMatches) {
        effectiveSport = "all";
      }
    }
    setDay(newDay);
    setGender(newG);
    setSport(effectiveSport);
    setSelectedClass(newClass);
    const params = new URLSearchParams();
    params.set("day", String(newDay));
    params.set("g", newG);
    if (effectiveSport !== "all") params.set("sport", effectiveSport);
    if (newClass !== "all") params.set("class", newClass);
    router.replace(`/schedule?${params.toString()}`, { scroll: false });
  };

  // Filtered matches for the agenda
  const filteredMatches = useMemo(() => {
    return allMatches.filter((m) => {
      if (m.day !== day) return false;
      if (m.gender !== gender) return false;
      if (sport !== "all" && m.sportId !== sport) return false;
      if (selectedClass !== "all") {
        const homeClass = m.home?.replace(/-[mf]$/, "");
        const awayClass = m.away?.replace(/-[mf]$/, "");
        if (homeClass !== selectedClass && awayClass !== selectedClass) {
          return false;
        }
      }
      return true;
    }).sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
  }, [allMatches, day, gender, sport, selectedClass]);

  const finalsMatches = useMemo(() => {
    return allMatches
      .filter((m) => m.day === daysCount && m.round === m.rounds - 1)
      .sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
  }, [allMatches, daysCount]);

  if (loading) {
    return (
      <div
        role="status"
        className="mx-auto flex max-w-7xl flex-col items-center justify-center gap-3 px-4 py-20 text-center text-sm font-medium text-muted"
      >
        <Spinner size="lg" className="text-primary" />
        <span>Loading tournament schedule...</span>
      </div>
    );
  }

  if (loadError) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <h1 className="font-display text-4xl font-extrabold text-ink">Tournament draw</h1>
        <p role="alert" className="mt-4 rounded-xl border border-line bg-surface p-5 text-sm text-muted">
          {loadError}
        </p>
      </main>
    );
  }

  if (tournament?.status !== "live" || allMatches.length === 0) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <h1 className="font-display text-4xl font-extrabold tracking-tight text-ink sm:text-5xl">
          Tournament draw
        </h1>
        <Card className="mt-8 max-w-2xl p-6 sm:p-8">
          <h2 className="font-display text-2xl font-bold text-ink">Draw not published yet</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            {tournament?.status === "live"
              ? "The tournament is live, but the administrator has not published the fixtures yet."
              : "The official fixture draw will appear here when the administrator makes the tournament live."}
          </p>
        </Card>
      </main>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-10">
      {/* Page Header */}
      <div>
        <h1 className="mt-3 font-display text-4xl font-extrabold tracking-tight text-ink sm:text-5xl">
          Tournament draw & schedule
        </h1>
        <p className="mt-2 text-base text-muted max-w-2xl leading-relaxed">
          Official fixtures for {tournament.name}.{daysCount <= 5
            ? ` Day ${daysCount} may include finals and other knockout matches.`
            : ` Day ${daysCount} is reserved exclusively for finals.`}
        </p>
      </div>

      {/* Filter Bar */}
      <div className="space-y-4 rounded-2xl border border-line bg-surface p-4 sm:p-5 shadow-sm">
        {/* Day Tabs */}
        <div>
          <span className="block text-xs font-bold uppercase tracking-wider text-muted mb-2">
            Tournament Day
          </span>
          <ChipRow label="Tournament Days">
            {Array.from({ length: daysCount }, (_, index) => index + 1).map((d) => (
              <Chip
                key={d}
                active={day === d}
                onClick={() => updateFilters(d, gender, sport, selectedClass)}
              >
                {`Day ${d} · ${formatTournamentEventDate(eventDates[d - 1] ?? "")}${
                  d === daysCount ? " · Finals" : ""
                }`}
              </Chip>
            ))}
          </ChipRow>
        </div>

        {/* Category & Class Picker */}
        <div className="flex flex-col gap-4 border-t border-surface-alt pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="block text-xs font-bold uppercase tracking-wider text-muted mb-2">
              Tournament Category
            </span>
            <div className="flex items-center gap-2">
              <Chip
                active={gender === "male"}
                onClick={() => updateFilters(day, "male", sport, selectedClass)}
              >
                Men
              </Chip>
              <Chip
                active={gender === "female"}
                onClick={() => updateFilters(day, "female", sport, selectedClass)}
              >
                Women
              </Chip>
            </div>
          </div>

          <div>
            <label
              htmlFor="class-picker"
              className="block text-xs font-bold uppercase tracking-wider text-muted mb-2"
            >
              Filter by Class
            </label>
            <select
              id="class-picker"
              value={selectedClass}
              onChange={(e) => updateFilters(day, gender, sport, e.target.value)}
              className="rounded-xl border border-line bg-surface px-4 py-2 text-xs font-semibold text-ink shadow-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="all">All {displayClasses.length} classes</option>
              {displayClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Sport Chips */}
        <div className="border-t border-surface-alt pt-4">
          <span className="block text-xs font-bold uppercase tracking-wider text-muted mb-2">
            Sport Filter
          </span>
          <ChipRow label="Sports">
            <Chip
              active={sport === "all"}
              onClick={() => updateFilters(day, gender, "all", selectedClass)}
            >
              All sports
            </Chip>
            {availableSports.map((s) => (
              <Chip
                key={s.id}
                active={sport === s.id}
                onClick={() => updateFilters(day, gender, s.id, selectedClass)}
              >
                {s.name}
              </Chip>
            ))}
          </ChipRow>
        </div>
      </div>

      {/* Main Agenda Grid & Sidebar */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Agenda Table */}
        <div className="lg:col-span-8 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-ink sm:text-2xl">
              Day {day} · {gender === "male" ? "Men" : "Women"}
            </h2>
            <span className="rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-primary">
              {filteredMatches.length} {filteredMatches.length === 1 ? "match" : "matches"}
            </span>
          </div>

          <Card className="overflow-hidden p-0">
            <ResponsiveTable
              columns={[
                {
                  header: "Time",
                  cell: (row) => (
                    <span className="font-bold text-ink">
                      {formatTime12Hour(row.start)} – {formatTime12Hour(row.end)}
                    </span>
                  ),
                },
                {
                  header: "Sport",
                  cell: (row) => <SportBadge sportId={row.sportId} size="sm" />,
                },
                {
                  header: "Match",
                  cell: (row) => {
                    const h = getSlotLabel(row, 0);
                    const a = getSlotLabel(row, 1);
                    return (
                      <span className="font-semibold text-ink">
                        {h} <span className="font-normal text-muted">vs</span> {a}
                      </span>
                    );
                  },
                },
                {
                  header: "Venue",
                  accessorKey: "venueId",
                },
                {
                  header: "Round",
                  accessorKey: "roundName",
                },
                {
                  header: "Status",
                  cell: (row) => (
                    <div className="flex items-center gap-2">
                      <StatusPill
                        status={row.status}
                        provisional={row.provisional}
                      />
                      {row.status === "live" && row.score && (
                        <span className="font-mono text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-300 animate-pulse">
                          {row.score.home} - {row.score.away}
                        </span>
                      )}
                    </div>
                  ),
                },
              ]}
              data={filteredMatches}
              keyExtractor={(row) => row.id}
              emptyMessage={`No matches scheduled for Day ${day} with the current filters.`}
            />
          </Card>
        </div>

        {/* Aside / Rules & Integrity */}
        <aside className="lg:col-span-4 space-y-5">
          <Card className="p-5 space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-muted">
              Rest rule policy
            </div>
            <p className="text-sm text-ink leading-relaxed">
              After any match, every team rests a minimum of <b>60 minutes</b> before
              its next fixture in any sport.
            </p>
            <div className="rounded-xl border border-[#A7DDCB] bg-[#E2F3EC] p-3 text-xs font-semibold text-[#0B6A52]">
              {allMatches.length} administrator-published fixtures.
            </div>
          </Card>

          <Card className="p-5">
            <div className="text-xs font-bold uppercase tracking-wider text-muted mb-3">
              Match durations
            </div>
            <div className="divide-y divide-surface-alt text-xs font-medium">
              {sports.map((s) => (
                <div key={s.id} className="flex items-center justify-between py-2">
                  <SportBadge sportId={s.id} size="sm" />
                  <span className="font-bold text-ink">{s.minutes} min</span>
                </div>
              ))}
            </div>
          </Card>
        </aside>
      </div>

      {/* Finals Day Highlights Table */}
      {finalsMatches.length > 0 && <section className="space-y-4 pt-6 border-t border-line">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold text-ink">
              {daysCount <= 5 ? "Final & Knockout Day" : "Finals Day"} · Day {daysCount}
            </h2>
            <p className="text-xs text-muted mt-0.5">
              {daysCount <= 5
                ? "Finals and earlier knockout rounds may be scheduled on the final tournament day."
                : "All championship finals are scheduled for the final tournament day."}
            </p>
          </div>
          <span className="rounded-full bg-[#FFF6E3] border border-[#E7CE97] px-3 py-1 text-xs font-bold text-[#6B4600]">
            Provisional times
          </span>
        </div>

        <Card className="overflow-hidden p-0">
          <ResponsiveTable
            columns={[
              {
                header: "Day",
                cell: (row) => <span className="font-bold">Day {row.day}</span>,
              },
              {
                header: "Time",
                cell: (row) => (
                  <span className="font-bold text-ink">
                    {formatTime12Hour(row.start)} – {formatTime12Hour(row.end)}
                  </span>
                ),
              },
              {
                header: "Sport",
                cell: (row) => <SportBadge sportId={row.sportId} size="sm" />,
              },
              {
                header: "Category",
                cell: (row) => <GenderTag gender={row.gender} size="sm" />,
              },
              {
                header: "Final Fixture",
                cell: (row) => (
                  <span className="font-semibold text-ink">
                    {getSlotLabel(row, 0)} <span className="text-muted font-normal">vs</span> {getSlotLabel(row, 1)}
                  </span>
                ),
              },
              {
                header: "Venue",
                accessorKey: "venueId",
              },
            ]}
            data={finalsMatches}
            keyExtractor={(row) => row.id}
          />
        </Card>
      </section>}
    </div>
  );
}

export default function SchedulePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-16 text-center text-sm text-muted">
          Loading tournament schedule...
        </div>
      }
    >
      <ScheduleContent />
    </Suspense>
  );
}
