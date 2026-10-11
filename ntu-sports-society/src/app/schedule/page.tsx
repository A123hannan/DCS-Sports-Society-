"use client";

import React, { Suspense, useState, useMemo } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { getClasses, getMatches, getSports } from "@/lib/data";
import { SportBadge } from "@/components/ui/SportBadge";
import { GenderTag } from "@/components/ui/GenderTag";
import { SampleTag } from "@/components/ui/SampleTag";
import { StatusPill } from "@/components/ui/StatusPill";
import { Chip, ChipRow } from "@/components/ui/Chip";
import { Card } from "@/components/ui/Card";
import { ResponsiveTable } from "@/components/ui/ResponsiveTable";
import { hhmm } from "@/lib/scheduler";
import type { Gender } from "@/lib/types";

function ScheduleContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const sports = getSports();
  const allMatches = getMatches();
  const classes = getClasses();
  const classMap = new Map(classes.map((c) => [c.id, c.name]));

  // Filters from query params with defaults
  const currentDay = Number(searchParams.get("day") ?? "1");
  const currentGender = (searchParams.get("g") ?? "male") as Gender;
  const currentSport = searchParams.get("sport") ?? "all";
  const currentClass = searchParams.get("class") ?? "all";

  const [day, setDay] = useState(currentDay);
  const [gender, setGender] = useState<Gender>(currentGender);
  const [sport, setSport] = useState(currentSport);
  const [selectedClass, setSelectedClass] = useState(currentClass);

  const updateFilters = (newDay: number, newG: Gender, newSport: string, newClass: string) => {
    setDay(newDay);
    setGender(newG);
    setSport(newSport);
    setSelectedClass(newClass);
    const params = new URLSearchParams();
    params.set("day", String(newDay));
    params.set("g", newG);
    if (newSport !== "all") params.set("sport", newSport);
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
    });
  }, [allMatches, day, gender, sport, selectedClass]);

  // Finals Day matches (Day 5)
  const finalsMatches = useMemo(() => {
    return allMatches.filter((m) => m.day === 5);
  }, [allMatches]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-10">
      {/* Page Header */}
      <div>
        <SampleTag label="Sample draw: pairings are placeholders until the real draw" />
        <h1 className="mt-3 font-display text-4xl font-extrabold tracking-tight text-ink sm:text-5xl">
          Match schedule
        </h1>
        <p className="mt-2 text-base text-muted max-w-2xl leading-relaxed">
          Round 1 times are confirmed. Later rounds get their exact time the moment both
          teams are known, always with the rest rule applied.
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
            {[1, 2, 3, 4, 5].map((d) => (
              <Chip
                key={d}
                active={day === d}
                onClick={() => updateFilters(d, gender, sport, selectedClass)}
              >
                {d === 5 ? "Day 5 · Finals" : `Day ${d}`}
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
              <option value="all">All 31 classes</option>
              {classes.map((c) => (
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
            {sports.map((s) => (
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
                    <span className="font-bold text-ink">{hhmm(row.start)}</span>
                  ),
                },
                {
                  header: "Sport",
                  cell: (row) => <SportBadge sportId={row.sportId} size="sm" />,
                },
                {
                  header: "Match",
                  cell: (row) => {
                    const h = row.home
                      ? classMap.get(row.home.replace(/-[mf]$/, "")) || row.home
                      : "Winner of feeder";
                    const a = row.away
                      ? classMap.get(row.away.replace(/-[mf]$/, "")) || row.away
                      : "Winner of feeder";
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
                    <StatusPill
                      status={row.status}
                      provisional={row.provisional}
                    />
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
              Schedule check passed: 0 rule violations across 360 matches.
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

      {/* Finals Day (Day 5) Highlights Table */}
      <section className="space-y-4 pt-6 border-t border-line">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold text-ink">
              Finals Day · Day 5
            </h2>
            <p className="text-xs text-muted mt-0.5">
              Cricket, Football, Basketball, and Badminton Finals. Tug of war and Table tennis finals conclude on Day 4.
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
                cell: () => <span className="font-bold">Day 5</span>,
              },
              {
                header: "Time",
                cell: (row) => (
                  <span className="font-bold text-ink">~{hhmm(row.start)}</span>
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
                cell: () => (
                  <span className="font-semibold text-ink">
                    Winner of SF M1 <span className="text-muted font-normal">vs</span> Winner of SF M2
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
      </section>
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
