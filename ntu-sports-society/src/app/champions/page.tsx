import React from "react";
import { getChampions, getClasses } from "@/lib/data";
import { SportBadge } from "@/components/ui/SportBadge";
import { GenderTag } from "@/components/ui/GenderTag";
import { SampleTag } from "@/components/ui/SampleTag";
import { Medal } from "@/components/ui/Medal";
import { Card } from "@/components/ui/Card";
import { ResponsiveTable } from "@/components/ui/ResponsiveTable";

export default function ChampionsPage() {
  const champions = getChampions();
  const classes = getClasses();
  const classMap = new Map(classes.map((c) => [c.id, c.name]));

  // Defending champions 2025
  const men2025 = champions.filter((c) => c.year === 2025 && c.gender === "male");
  const women2025 = champions.filter((c) => c.year === 2025 && c.gender === "female");

  // Past winners data per year for Men
  const years = [2025, 2024, 2023];

  const getWinnerFor = (year: number, sportId: string, gender: "male" | "female") => {
    const rec = champions.find(
      (c) => c.year === year && c.sportId === sportId && c.gender === gender
    );
    if (!rec) return "–";
    return classMap.get(rec.championClassId) || rec.championClassId.toUpperCase();
  };

  const menTableData = years.map((yr) => ({
    year: yr,
    cricket: getWinnerFor(yr, "cricket", "male"),
    football: getWinnerFor(yr, "football", "male"),
    basketball: getWinnerFor(yr, "basketball", "male"),
    badminton: getWinnerFor(yr, "badminton", "male"),
    tugofwar: getWinnerFor(yr, "tugofwar", "male"),
    tabletennis: getWinnerFor(yr, "tabletennis", "male"),
  }));

  const womenTableData = years.map((yr) => ({
    year: yr,
    cricket: getWinnerFor(yr, "cricket", "female"),
    football: getWinnerFor(yr, "football", "female"),
    basketball: getWinnerFor(yr, "basketball", "female"),
    badminton: getWinnerFor(yr, "badminton", "female"),
    tugofwar: getWinnerFor(yr, "tugofwar", "female"),
    tabletennis: getWinnerFor(yr, "tabletennis", "female"),
  }));

  const mostTitles = [
    { rank: 1 as const, team: "BSCS 1B", gender: "female" as const, count: 4 },
    { rank: 2 as const, team: "AI 3C", gender: "male" as const, count: 3 },
    { rank: 3 as const, team: "CET 3B", gender: "male" as const, count: 2 },
  ];

  return (
    <div className="space-y-16 pb-16">
      {/* Header */}
      <section className="mx-auto max-w-7xl px-4 pt-10 sm:px-6 lg:px-8">
        <div className="max-w-3xl">
          <SampleTag label="Sample data" />
          <h1 className="mt-4 font-display text-4xl font-extrabold tracking-tight text-ink sm:text-5xl">
            Hall of Fame
          </h1>
          <p className="mt-3 text-base text-muted sm:text-lg">
            Every champion class of the tournament, for men and for women.
            Replace these sample records with the society&apos;s verified archives.
          </p>
        </div>
      </section>

      {/* Defending Champions 2025 */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-8">
        <div>
          <h2 className="font-display text-2xl font-bold text-ink sm:text-3xl">
            Defending champions · 2025
          </h2>
          <div className="mt-4 flex items-center gap-2">
            <span className="font-display text-sm font-bold uppercase tracking-wider text-muted">
              Men&apos;s Tournaments
            </span>
            <GenderTag gender="male" size="sm" />
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {men2025.map((c) => {
              const champName = classMap.get(c.championClassId) || c.championClassId.toUpperCase();
              const runnerName = c.runnerUpClassId
                ? classMap.get(c.runnerUpClassId) || c.runnerUpClassId.toUpperCase()
                : null;
              return (
                <Card key={`men-${c.sportId}`} className="p-4">
                  <div className="flex items-center justify-between">
                    <SportBadge sportId={c.sportId} size="sm" />
                    <Medal rank={1} size="sm" />
                  </div>
                  <div className="mt-3 font-display text-xl font-bold text-ink">
                    {champName}
                  </div>
                  {runnerName && (
                    <div className="text-xs text-muted mt-1">
                      Runner-up: {runnerName}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        </div>

        <div>
          <div className="flex items-center gap-2">
            <span className="font-display text-sm font-bold uppercase tracking-wider text-muted">
              Women&apos;s Tournaments
            </span>
            <GenderTag gender="female" size="sm" />
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {women2025.map((c) => {
              const champName = classMap.get(c.championClassId) || c.championClassId.toUpperCase();
              const runnerName = c.runnerUpClassId
                ? classMap.get(c.runnerUpClassId) || c.runnerUpClassId.toUpperCase()
                : null;
              return (
                <Card key={`women-${c.sportId}`} className="p-4">
                  <div className="flex items-center justify-between">
                    <SportBadge sportId={c.sportId} size="sm" />
                    <Medal rank={1} size="sm" />
                  </div>
                  <div className="mt-3 font-display text-xl font-bold text-ink">
                    {champName}
                  </div>
                  {runnerName && (
                    <div className="text-xs text-muted mt-1">
                      Runner-up: {runnerName}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* Past Winners Roll of Honour & Leaderboard */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          {/* Past Winners Tables */}
          <div className="lg:col-span-8 space-y-10">
            <div>
              <div className="mb-4 flex items-center justify-between">
                <h3 className="font-display text-xl font-bold text-ink">
                  Past winners · Men
                </h3>
                <GenderTag gender="male" size="sm" />
              </div>
              <Card className="overflow-hidden p-0">
                <ResponsiveTable
                  columns={[
                    { header: "Year", accessorKey: "year" },
                    { header: "Cricket", accessorKey: "cricket" },
                    { header: "Football", accessorKey: "football" },
                    { header: "Basketball", accessorKey: "basketball" },
                    { header: "Badminton", accessorKey: "badminton" },
                    { header: "Tug of War", accessorKey: "tugofwar" },
                    { header: "Table Tennis", accessorKey: "tabletennis" },
                  ]}
                  data={menTableData}
                  keyExtractor={(r) => String(r.year)}
                />
              </Card>
            </div>

            <div>
              <div className="mb-4 flex items-center justify-between">
                <h3 className="font-display text-xl font-bold text-ink">
                  Past winners · Women
                </h3>
                <GenderTag gender="female" size="sm" />
              </div>
              <Card className="overflow-hidden p-0">
                <ResponsiveTable
                  columns={[
                    { header: "Year", accessorKey: "year" },
                    { header: "Cricket", accessorKey: "cricket" },
                    { header: "Football", accessorKey: "football" },
                    { header: "Basketball", accessorKey: "basketball" },
                    { header: "Badminton", accessorKey: "badminton" },
                    { header: "Tug of War", accessorKey: "tugofwar" },
                    { header: "Table Tennis", accessorKey: "tabletennis" },
                  ]}
                  data={womenTableData}
                  keyExtractor={(r) => String(r.year)}
                />
              </Card>
            </div>
          </div>

          {/* Most Titles Leaderboard */}
          <div className="lg:col-span-4">
            <h3 className="font-display text-xl font-bold text-ink mb-4">
              Most Titles Leaderboard
            </h3>
            <Card className="p-4 space-y-3">
              {mostTitles.map((item) => (
                <div
                  key={item.team}
                  className="flex items-center justify-between border-b border-surface-alt pb-3 last:border-b-0 last:pb-0"
                >
                  <div className="flex items-center gap-3">
                    <Medal rank={item.rank} size="sm" label={String(item.rank)} />
                    <div>
                      <span className="font-display font-bold text-ink text-sm">
                        {item.team}
                      </span>
                      <div className="mt-0.5">
                        <GenderTag gender={item.gender} size="sm" />
                      </div>
                    </div>
                  </div>
                  <span className="rounded-full bg-primary-soft px-2.5 py-1 text-xs font-bold text-primary">
                    {item.count} titles
                  </span>
                </div>
              ))}
            </Card>
          </div>
        </div>
      </section>

      {/* Records and Awards */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <h2 className="font-display text-2xl font-bold text-ink sm:text-3xl mb-6">
          Records and awards
        </h2>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
          <Card hover className="p-5">
            <div className="text-xs font-bold uppercase tracking-wider text-muted">
              Highest team score
            </div>
            <div className="mt-3 font-display text-2xl font-bold text-ink">
              [Record Score]
            </div>
            <div className="mt-1 text-xs text-muted">[Class] · [Year]</div>
          </Card>

          <Card hover className="p-5">
            <div className="text-xs font-bold uppercase tracking-wider text-muted">
              Player of the tournament
            </div>
            <div className="mt-3 font-display text-2xl font-bold text-ink">
              [Player name]
            </div>
            <div className="mt-1 text-xs text-muted">[Class] · [Year]</div>
          </Card>

          <Card hover className="p-5">
            <div className="text-xs font-bold uppercase tracking-wider text-muted">
              Fair play trophy
            </div>
            <div className="mt-3 font-display text-2xl font-bold text-ink">
              [Class name]
            </div>
            <div className="mt-1 text-xs text-muted">[Class] · [Year]</div>
          </Card>
        </div>
      </section>
    </div>
  );
}
