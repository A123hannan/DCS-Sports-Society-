import React from "react";
import { getClasses } from "@/lib/data";
import { getChampionsAsync } from "@/lib/portal-data";
import { SportBadge } from "@/components/ui/SportBadge";
import { GenderTag } from "@/components/ui/GenderTag";
import { Medal } from "@/components/ui/Medal";
import { Card } from "@/components/ui/Card";
import { ResponsiveTable } from "@/components/ui/ResponsiveTable";
import { PhotoLightbox } from "@/components/ui/PhotoLightbox";

export const revalidate = 300;

export default async function ChampionsPage() {
  const champions = await getChampionsAsync();
  const classes = getClasses();
  const classMap = new Map(classes.map((c) => [c.id, c.name]));

  const latestYear = Math.max(...champions.map((champion) => champion.year), 0);
  const menLatest = champions.filter(
    (champion) => champion.year === latestYear && champion.gender === "male"
  );
  const womenLatest = champions.filter(
    (champion) => champion.year === latestYear && champion.gender === "female"
  );
  const years = [...new Set(champions.map((champion) => champion.year))].sort(
    (a, b) => b - a
  );

  const getWinnerFor = (
    year: number,
    sportId: string,
    gender: "male" | "female"
  ) => {
    const rec = champions.find(
      (c) => c.year === year && c.sportId === sportId && c.gender === gender
    );
    if (!rec) return "–";
    return (
      classMap.get(rec.championClassId) || rec.championClassId.toUpperCase()
    );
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

  const titlesByTeam = new Map<
    string,
    { classId: string; gender: "male" | "female"; count: number }
  >();
  for (const champion of champions) {
    const key = `${champion.gender}:${champion.championClassId}`;
    const current = titlesByTeam.get(key);
    titlesByTeam.set(key, {
      classId: champion.championClassId,
      gender: champion.gender,
      count: (current?.count ?? 0) + 1,
    });
  }
  const mostTitles = [...titlesByTeam.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 3)
    .map((entry, index) => ({
      rank: (index + 1) as 1 | 2 | 3,
      team: classMap.get(entry.classId) || entry.classId.toUpperCase(),
      gender: entry.gender,
      count: entry.count,
    }));

  return (
    <div className="space-y-16 pb-16">
      {/* Header */}
      <section className="mx-auto max-w-7xl px-4 pt-10 sm:px-6 lg:px-8">
        <div className="max-w-3xl">
          <h1 className="mt-4 font-display text-4xl font-extrabold tracking-tight text-ink sm:text-5xl">
            Hall of Fame
          </h1>
          <p className="mt-3 text-base text-muted sm:text-lg">
            Verified championship records for the men&apos;s and women&apos;s
            tournaments.
          </p>
        </div>
      </section>

      {/* Latest defending champions */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-8">
        <div>
          <h2 className="font-display text-2xl font-bold text-ink sm:text-3xl">
            {latestYear
              ? `Defending champions · ${latestYear}`
              : "Defending champions"}
          </h2>
          {champions.length === 0 && (
            <p className="mt-3 text-sm text-muted">
              No verified champion records have been published yet.
            </p>
          )}
          <div className="mt-4 flex items-center gap-2">
            <span className="font-display text-sm font-bold uppercase tracking-wider text-muted">
              Men&apos;s Tournaments
            </span>
            <GenderTag gender="male" size="sm" />
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {menLatest.map((c, idx) => {
              const champName =
                classMap.get(c.championClassId) ||
                c.championClassId.toUpperCase();
              const runnerName = c.runnerUpClassId
                ? classMap.get(c.runnerUpClassId) ||
                  c.runnerUpClassId.toUpperCase()
                : null;
              return (
                <Card key={`men-${c.sportId}-${c.championClassId}-${idx}`} className="p-4">
                  {c.photoUrl && (
                    <PhotoLightbox
                      src={c.photoUrl}
                      alt={`${champName} ${c.sportId} champions`}
                      className="relative mb-4 h-40 w-full overflow-hidden rounded-xl bg-surface-alt"
                      imageClassName="object-cover"
                    />
                  )}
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
                  {c.scoreSummary && (
                    <p className="mt-2 text-xs text-muted">{c.scoreSummary}</p>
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
            {womenLatest.map((c, idx) => {
              const champName =
                classMap.get(c.championClassId) ||
                c.championClassId.toUpperCase();
              const runnerName = c.runnerUpClassId
                ? classMap.get(c.runnerUpClassId) ||
                  c.runnerUpClassId.toUpperCase()
                : null;
              return (
                <Card key={`women-${c.sportId}-${c.championClassId}-${idx}`} className="p-4">
                  {c.photoUrl && (
                    <PhotoLightbox
                      src={c.photoUrl}
                      alt={`${champName} ${c.sportId} champions`}
                      className="relative mb-4 h-40 w-full overflow-hidden rounded-xl bg-surface-alt"
                      imageClassName="object-contain"
                    />
                  )}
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
                  {c.scoreSummary && (
                    <p className="mt-2 text-xs text-muted">{c.scoreSummary}</p>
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
                  emptyMessage="No verified men's championship records are available yet."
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
                  emptyMessage="No verified women's championship records are available yet."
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
              {mostTitles.length === 0 ? (
                <p className="text-sm text-muted">
                  The leaderboard will appear when verified results are
                  available.
                </p>
              ) : (
                mostTitles.map((item) => (
                  <div
                    key={item.team}
                    className="flex items-center justify-between border-b border-surface-alt pb-3 last:border-b-0 last:pb-0"
                  >
                    <div className="flex items-center gap-3">
                      <Medal
                        rank={item.rank}
                        size="sm"
                        label={String(item.rank)}
                      />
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
                ))
              )}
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
