import React from "react";
import Link from "next/link";
import { getClasses, getSports } from "@/lib/data";
import { getAnnouncements, getChampions, getGallery } from "@/lib/portal-data";
import { loadPortalContent } from "@/lib/content-store";
import { getStoredMatches } from "@/lib/schedule-store";
import { SportBadge } from "@/components/ui/SportBadge";
import { GenderTag } from "@/components/ui/GenderTag";
import { NoteCallout } from "@/components/ui/NoteCallout";
import { StatusPill } from "@/components/ui/StatusPill";
import { Medal } from "@/components/ui/Medal";
import { Card } from "@/components/ui/Card";
import { ResponsiveTable } from "@/components/ui/ResponsiveTable";
import { PhotoLightbox } from "@/components/ui/PhotoLightbox";
import { hhmm } from "@/lib/scheduler";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const sports = getSports();
  const portalContent = loadPortalContent();
  const tournament = portalContent.tournament;
  const allMatches = tournament.status === "live" ? getStoredMatches() : [];
  const champions = getChampions();
  const announcements = getAnnouncements();
  const gallery = getGallery();
  const classes = getClasses();
  const classMap = new Map(classes.map((c) => [c.id, c.name]));

  const day1Matches = allMatches.filter((m) => m.day === 1).slice(0, 8);
  const nextMatch = allMatches.find(
    (match) => match.status === "scheduled" && match.venueId
  );

  const latestChampionYear = Math.max(
    ...champions.map((champion) => champion.year),
    0
  );
  const menChamps = champions.filter(
    (champion) =>
      champion.year === latestChampionYear && champion.gender === "male"
  );

  // Glance stats
  const glanceData = sports.map((s) => {
    const sMatches = allMatches.filter((m) => m.sportId === s.id);
    return {
      sportId: s.id,
      name: s.name,
      dayCounts: Object.fromEntries(
        Array.from({ length: tournament.days }, (_, index) => [
          index + 1,
          sMatches.filter((match) => match.day === index + 1).length,
        ])
      ),
    };
  });

  return (
    <div className="space-y-16 pb-16">
      {/* Hero Section */}
      <section className="mx-auto max-w-7xl px-4 pt-10 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          {/* Left Hero copy */}
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary-soft px-3 py-1 text-xs font-semibold text-primary">
              <span>📅</span>
              {tournament.status === "live"
                ? `${tournament.days}-day tournament · Live now`
                : "Tournament schedule will be published when the tournament goes live"}
            </div>
            <h1 className="mt-4 font-display text-4xl font-extrabold tracking-tight text-ink sm:text-5xl lg:text-6xl">
              Every class plays. <br />
              <span className="text-primary">Every match is fair.</span>
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-muted sm:text-lg">
              Cricket, football, basketball, badminton, tug of war and table
              tennis for all 31 classes. Men&apos;s and women&apos;s tournaments
              run separately, with a clash-free schedule.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href={tournament.status === "live" ? "/schedule" : "/about"}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-primary hover:bg-blue-800 px-6 py-3 font-sans text-sm font-bold text-white shadow-sm transition-all  active:scale-98"
              >
                {tournament.status === "live"
                  ? "See tournament matches"
                  : "About the society"}
              </Link>
              <Link
                href="/dashboard"
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-line bg-surface px-6 py-3 font-sans text-sm font-bold text-ink transition-all hover:bg-surface-alt active:scale-98"
              >
                Find my team
              </Link>
            </div>
          </div>

          {/* Current fixtures are intentionally absent until the tournament is live. */}
          {tournament.status === "live" && (
            <div className="lg:col-span-5">
              <Card className="p-6 shadow-[0_16px_40px_rgba(15,42,36,0.08)]">
                <div className="flex items-center justify-between border-b border-surface-alt pb-3">
                  <span className="rounded-md border border-[#E6C687] bg-[#FFF6E3] px-2.5 py-0.5 text-xs font-bold text-[#6B4600]">
                    {nextMatch ? "Up next" : "Fixtures"}
                  </span>
                  <span className="text-xs text-muted">
                    {nextMatch
                      ? `Day ${nextMatch.day} · Official schedule`
                      : "No upcoming fixtures"}
                  </span>
                </div>

                {nextMatch ? (
                  <>
                    <div className="mt-4 flex items-center gap-2">
                      <SportBadge
                        sportId={nextMatch.sportId}
                        name={
                          sports.find((sport) => sport.id === nextMatch.sportId)
                            ?.name
                        }
                        size="sm"
                      />
                      <GenderTag gender={nextMatch.gender} size="sm" />
                    </div>
                    <div className="mt-3 font-display text-2xl font-bold text-ink">
                      {nextMatch.home ?? "Winner of feeder"}{" "}
                      <span className="text-muted font-normal text-lg">vs</span>{" "}
                      {nextMatch.away ?? "Winner of feeder"}
                    </div>
                    <p className="mt-1 text-sm text-muted">
                      {nextMatch.venueId} · {hhmm(nextMatch.start)}
                    </p>
                    <NoteCallout variant="rest" className="mt-5">
                      Fixtures and times are generated from the configured
                      tournament.
                    </NoteCallout>
                  </>
                ) : (
                  <p className="mt-4 text-sm text-muted">
                    The tournament is live, but there are no scheduled matches
                    remaining.
                  </p>
                )}
              </Card>
            </div>
          )}
        </div>
      </section>

      {/* Tournament at a glance */}
      {tournament.status === "live" && allMatches.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-4">
            <h2 className="font-display text-2xl font-bold text-ink sm:text-3xl">
              The tournament at a glance
            </h2>
            <p className="mt-1 text-sm text-muted">
              Men&apos;s and women&apos;s fixtures across the {tournament.days}{" "}
              configured tournament days.
            </p>
          </div>

          <Card className="overflow-hidden p-0">
            <ResponsiveTable
              columns={[
                {
                  header: "Sport",
                  cell: (row) => (
                    <SportBadge
                      sportId={row.sportId}
                      name={row.name}
                      size="sm"
                    />
                  ),
                },
                ...Array.from({ length: tournament.days }, (_, index) => ({
                  header: `Day ${index + 1}`,
                  cell: (row: (typeof glanceData)[number]) => {
                    const count = row.dayCounts[index + 1] ?? 0;
                    return count > 0 ? (
                      <span className="font-bold text-ink">
                        {count}{" "}
                        <span className="text-xs text-muted font-normal">
                          matches
                        </span>
                      </span>
                    ) : (
                      <span className="text-muted">–</span>
                    );
                  },
                })),
              ]}
              data={glanceData}
              keyExtractor={(row) => row.sportId}
            />
          </Card>
        </section>
      )}

      {/* Six sports grid */}
      {tournament.status === "live" && allMatches.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="font-display text-2xl font-bold text-ink sm:text-3xl mb-6">
            Six sports, two tournaments each
          </h2>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {sports.map((s) => (
              <Card key={s.id} hover className="flex flex-col justify-between">
                <div>
                  <SportBadge sportId={s.id} name={s.name} size="md" />
                  <h3 className="mt-4 font-display text-xl font-bold text-ink">
                    {s.name}
                  </h3>
                  <p className="mt-1 text-sm text-muted">
                    {s.minutes} min per match · {s.buffer} min buffer
                    <br />
                    Knockout · Men and Women
                  </p>
                </div>
                <div className="mt-5 border-t border-surface-alt pt-3">
                  <Link
                    href={`/sports/${s.id}`}
                    className="inline-flex items-center text-xs font-bold text-primary hover:underline"
                  >
                    Squads and fixtures →
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* Day 1 featured matches */}
      {tournament.status === "live" && allMatches.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold text-ink sm:text-3xl">
                Day 1 matches
              </h2>
              <p className="mt-0.5 text-sm text-muted">
                First round fixtures across all featured grounds and courts.
              </p>
            </div>
            <span className="inline-flex items-center rounded-full border border-primary/25 bg-primary-soft px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-primary">
              Official tournament draw
            </span>
          </div>

          <Card className="overflow-hidden p-0">
            <ResponsiveTable
              columns={[
                {
                  header: "Time",
                  cell: (row) => (
                    <span className="font-bold text-ink">
                      {hhmm(row.start)}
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
                  header: "Match",
                  cell: (row) => {
                    const h = row.home
                      ? classMap.get(row.home.replace(/-[mf]$/, "")) || row.home
                      : "TBD";
                    const a = row.away
                      ? classMap.get(row.away.replace(/-[mf]$/, "")) || row.away
                      : "TBD";
                    return (
                      <span className="font-semibold text-ink">
                        {h} <span className="font-normal text-muted">vs</span>{" "}
                        {a}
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
              data={day1Matches}
              keyExtractor={(row) => row.id}
            />
          </Card>

          <div className="mt-4">
            <Link
              href="/schedule"
              className="inline-flex items-center text-sm font-bold text-primary hover:underline"
            >
              Full tournament schedule →
            </Link>
          </div>
        </section>
      )}

      {/* Defending champions strip */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-muted">
                Official records
              </span>
            </div>
            <h2 className="mt-2 font-display text-2xl font-bold text-ink sm:text-3xl">
              {latestChampionYear
                ? `Defending champions · ${latestChampionYear}`
                : "Defending champions"}
            </h2>
          </div>
          <Link
            href="/champions"
            className="hidden text-sm font-bold text-primary hover:underline sm:inline-block"
          >
            Hall of Fame →
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {menChamps.map((c) => {
            const champName =
              classMap.get(c.championClassId) ||
              c.championClassId.toUpperCase();
            const runnerName = c.runnerUpClassId
              ? classMap.get(c.runnerUpClassId) ||
              c.runnerUpClassId.toUpperCase()
              : null;
            return (
              <Card key={`${c.sportId}-${c.gender}`} className="p-4">
                {c.photoUrl && (
                  <PhotoLightbox
                    src={c.photoUrl}
                    alt={`${champName} ${c.sportId} champions`}
                    className="relative mb-4 h-36 w-full overflow-hidden rounded-xl bg-surface-alt"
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

        <div className="mt-4 sm:hidden">
          <Link
            href="/champions"
            className="inline-flex items-center text-sm font-bold text-primary hover:underline"
          >
            Hall of Fame →
          </Link>
        </div>
      </section>

      {/* Announcements & Gallery */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Announcements */}
          <div className="lg:col-span-6">
            <Card className="h-full p-6">
              <div className="flex items-center justify-between border-b border-surface-alt pb-3 mb-4">
                <h3 className="font-display text-xl font-bold text-ink">
                  Announcements & Notices
                </h3>
                <span className="text-xs font-semibold text-muted">
                  Latest updates
                </span>
              </div>
              <div className="divide-y divide-line/60">
                {announcements.map((item) => (
                  <div key={item.id} className="py-3.5 first:pt-0 last:pb-0">
                    <h4 className="font-bold text-sm text-ink">{item.title}</h4>
                    <p className="mt-1 text-xs text-muted leading-relaxed">
                      {item.date} · {item.summary}
                    </p>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          {/* Gallery Highlights */}
          <div className="lg:col-span-6">
            <Card className="h-full p-6">
              <div className="flex items-center justify-between border-b border-surface-alt pb-3 mb-4">
                <h3 className="font-display text-xl font-bold text-ink">
                  From the last tournament
                </h3>
                <span className="text-xs font-bold text-primary">Photos</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {gallery.map((g) => (
                  <article
                    key={g.id}
                    className="group flex flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-xs transition-shadow hover:shadow-md"
                  >
                    {g.photoUrl ? (
                      <>
                        <PhotoLightbox
                          src={g.photoUrl}
                          alt={g.label}
                          className="relative block aspect-[16/10] sm:aspect-[4/3] w-full overflow-hidden bg-surface-alt"
                          imageClassName="object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                        <div className="p-3">
                          <p className="text-sm font-bold text-ink line-clamp-1">
                            {g.label}
                          </p>
                          <p className="mt-0.5 text-xs capitalize text-muted font-medium">
                            {g.sport}
                          </p>
                        </div>
                      </>
                    ) : (
                      <>
                        <div
                          className="flex aspect-[16/10] sm:aspect-[4/3] items-center justify-center p-3 text-center text-sm font-bold text-ink"
                          style={{ backgroundColor: g.color }}
                        >
                          {g.label}
                        </div>
                        <div className="p-3">
                          <p className="text-sm font-bold text-ink line-clamp-1">
                            {g.label}
                          </p>
                          <p className="mt-0.5 text-xs capitalize text-muted font-medium">
                            {g.sport}
                          </p>
                        </div>
                      </>
                    )}
                  </article>
                ))}
              </div>
            </Card>
          </div>
        </div>
      </section>

      {/* About Strip Banner */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-primary/20 bg-primary-soft p-8 sm:p-10">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl font-bold text-ink sm:text-3xl">
                About the Sports Society
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#27413A] sm:text-base">
                {portalContent.contact.aboutDescription}
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/about"
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-all hover:bg-[#09664E]"
              >
                About us
              </Link>
              <Link
                href="/about#committee"
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-primary/30 bg-white px-5 py-2.5 text-sm font-bold text-primary transition-all hover:bg-surface-alt"
              >
                Committee
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
