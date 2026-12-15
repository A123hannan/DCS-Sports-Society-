import React from "react";
import Link from "next/link";
import { getClasses, getSports } from "@/lib/data";
import { getAnnouncementsAsync, getChampionsAsync, getGalleryAsync } from "@/lib/portal-data";
import { loadPortalContentAsync } from "@/lib/content-store";
import { getAllEnrichedMatches, hydrateMatchStoreFromSupabase } from "@/lib/match-store";
import { getStoredMatchesAsync } from "@/lib/schedule-store";
import { LiveMatchesBroadcast } from "@/components/tournament/LiveMatchesBroadcast";
import { ScheduleLaunchCountdown } from "@/components/tournament/ScheduleLaunchCountdown";
import { SportBadge } from "@/components/ui/SportBadge";
import { GenderTag } from "@/components/ui/GenderTag";
import { NoteCallout } from "@/components/ui/NoteCallout";
import { StatusPill } from "@/components/ui/StatusPill";
import { Medal } from "@/components/ui/Medal";
import { Card } from "@/components/ui/Card";
import { ResponsiveTable } from "@/components/ui/ResponsiveTable";
import { PhotoLightbox } from "@/components/ui/PhotoLightbox";
import { VideoLightbox } from "@/components/ui/VideoLightbox";
import { formatTime12Hour } from "@/lib/scheduler";

export const revalidate = 30;

export default async function HomePage() {
  const sports = getSports();
  const portalContent = await loadPortalContentAsync();
  const tournament = portalContent.tournament;
  let allMatches: ReturnType<typeof getAllEnrichedMatches> = [];
  if (tournament.status === "live") {
    const [, storedSchedule] = await Promise.all([
      hydrateMatchStoreFromSupabase(),
      getStoredMatchesAsync(),
    ]);
    allMatches = getAllEnrichedMatches(
      true,
      storedSchedule?.length ? storedSchedule : undefined
    );
  }
  const [champions, announcements, gallery] = await Promise.all([
    getChampionsAsync(),
    getAnnouncementsAsync(),
    getGalleryAsync(),
  ]);
  const galleryHighlights = gallery.slice(0, 4);
  const classes = getClasses();
  const classMap = new Map(classes.map((c) => [c.id, c.name]));

  const day1Matches = allMatches.filter((m) => m.day === 1).slice(0, 8);

  // All scheduled fixtures
  const scheduledMatches = allMatches.filter((m) => m.status === "scheduled");

  // Nearest up-next match w.r.t time (minimum day, then minimum start time).
  // If multiple matches share the exact same earliest time, pick one randomly.
  let nearestUpNextMatch: (typeof allMatches)[number] | null = null;
  if (scheduledMatches.length > 0) {
    const minDay = Math.min(...scheduledMatches.map((m) => m.day));
    const dayMatches = scheduledMatches.filter((m) => m.day === minDay);
    const minStart = Math.min(...dayMatches.map((m) => m.startMinutes || 0));
    const earliestMatches = dayMatches.filter(
      (m) => (m.startMinutes || 0) === minStart
    );
    nearestUpNextMatch =
      earliestMatches[Math.floor(Math.random() * earliestMatches.length)];
  }

  const latestChampionYear = Math.max(
    ...champions.map((champion) => champion.year),
    0
  );
  const menChamps = champions.filter(
    (champion) =>
      champion.year === latestChampionYear && champion.gender === "male"
  ).slice(0, 4);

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
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12">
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
              tennis for all departmental classes. Men&apos;s and women&apos;s tournaments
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
          {tournament.status === "upcoming" && (
            <div className="lg:col-span-5">
              {tournament.scheduleLaunchAt ? (
                <ScheduleLaunchCountdown
                  targetAt={`${tournament.scheduleLaunchAt}:00+05:00`}
                />
              ) : (
                <Card className="h-full border-primary/20 bg-primary-soft/70 p-6">
                  <h2 className="font-display text-lg font-bold text-ink">
                    Launch time to be announced
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-muted">
                    The tournament schedule will appear here when the launch
                    time is set by the Society.
                  </p>
                </Card>
              )}
            </div>
          )}
          {/* Nearest Up Next Fixture Display */}
          {tournament.status === "live" && (
            <div className="lg:col-span-5">
              <Card className="p-6 shadow-[0_16px_40px_rgba(15,42,36,0.08)] border-2 border-primary/20">
                <div className="flex items-center justify-between border-b border-surface-alt pb-3">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-black text-amber-800">
                    <span>⏳</span> UP NEXT MATCH
                  </span>
                  <span className="text-xs text-muted">
                    {nearestUpNextMatch
                      ? `Day ${nearestUpNextMatch.day} · Official Schedule`
                      : "No upcoming fixtures"}
                  </span>
                </div>

                {nearestUpNextMatch ? (
                  <>
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <SportBadge
                        sportId={nearestUpNextMatch.sportId}
                        name={nearestUpNextMatch.sportName}
                        size="sm"
                      />
                      <GenderTag gender={nearestUpNextMatch.gender} size="sm" />
                      {nearestUpNextMatch.roundName && (
                        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider bg-slate-100 px-2 py-0.5 rounded-md">
                          {nearestUpNextMatch.roundName}
                        </span>
                      )}
                    </div>

                    <div className="mt-3.5 font-display text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
                      {nearestUpNextMatch.homeTeamName}{" "}
                      <span className="text-muted font-normal text-lg sm:text-xl">vs</span>{" "}
                      {nearestUpNextMatch.awayTeamName}
                    </div>

                    <div className="mt-4 rounded-xl border border-line bg-surface-alt/70 p-3.5 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-muted flex items-center gap-1.5">
                          <span>📍</span> Venue:
                        </span>
                        <strong className="text-ink">
                          {nearestUpNextMatch.venueName || nearestUpNextMatch.venueId}
                        </strong>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-muted flex items-center gap-1.5">
                          <span>⏰</span> Scheduled Time:
                        </span>
                        <strong className="text-primary font-mono text-sm">
                          {nearestUpNextMatch.startTimeFormatted || formatTime12Hour(nearestUpNextMatch.startMinutes)}
                        </strong>
                      </div>
                      {nearestUpNextMatch.assignment?.umpireName && (
                        <div className="flex items-center justify-between border-t border-line/60 pt-2">
                          <span className="text-muted flex items-center gap-1.5">
                            <span>⚖️</span> Official:
                          </span>
                          <strong className="text-slate-700">
                            {nearestUpNextMatch.assignment.umpireName}
                          </strong>
                        </div>
                      )}
                    </div>

                    <NoteCallout variant="rest" className="mt-4">
                      Official scheduled fixture. Live scorecard and real-time commentary will stream once the match commences.
                    </NoteCallout>

                    <div className="mt-5 pt-3 border-t border-line/80 flex items-center justify-between">
                      <span className="text-xs text-muted">
                        Total {scheduledMatches.length} fixtures in draw
                      </span>
                      <Link
                        href="/schedule"
                        className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
                      >
                        Full Schedule →
                      </Link>
                    </div>
                  </>
                ) : (
                  <p className="mt-4 text-sm text-muted">
                    The tournament is live, but there are no scheduled matches remaining.
                  </p>
                )}
              </Card>
            </div>
          )}
        </div>
      </section>

      {/* Live Broadcast & Scorecard Center */}
      <LiveMatchesBroadcast />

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
                      {row.startTimeFormatted || formatTime12Hour(row.startMinutes ?? row.start)}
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
                    const h =
                      row.homeTeamName ||
                      (row.homeTeamId
                        ? classMap.get(row.homeTeamId.replace(/-[mf]$/, "")) || row.homeTeamId
                        : "TBD");
                    const a =
                      row.awayTeamName ||
                      (row.awayTeamId
                        ? classMap.get(row.awayTeamId.replace(/-[mf]$/, "")) || row.awayTeamId
                        : "TBD");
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
                  cell: (row) => (
                    <span className="text-muted text-xs">
                      {row.venueName || row.venueId}
                    </span>
                  ),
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
        <div className="mb-4 flex flex-col items-start sm:flex-row sm:items-center sm:justify-between">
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
            className="max-[720px]:mt-[20px] text-sm font-bold text-primary hover:underline sm:inline-block"
          >
            Hall of Fame →
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
                <Link
                  href="/gallery"
                  className="rounded-md text-xs font-bold text-primary hover:text-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  Photos & Videos
                </Link>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {galleryHighlights.map((g) => (
                  <article
                    key={g.id}
                    className="relative min-w-0 overflow-hidden rounded-xl border border-line bg-transparent"
                  >
                    {g.videoUrl ? (
                      <div className="relative aspect-[4/3] w-full">
                        <VideoLightbox
                          src={g.videoUrl}
                          alt={g.label}
                          className="absolute inset-0 h-full w-full"
                          videoClassName="object-cover"
                        />
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-3 pt-8">
                          <p className="text-[10px] text-white md:text-sm md:font-bold">
                            {g.label}
                          </p>
                          <p className="line-clamp-1 text-[8px] capitalize text-white/80 md:mt-0.5 md:text-xs">
                            {g.sport}
                          </p>
                        </div>
                      </div>
                    ) : g.photoUrl ? (
                      <>
                        <PhotoLightbox
                          src={g.photoUrl}
                          alt={g.label}
                          className="relative block aspect-[4/3] w-full bg-transparent"
                          imageClassName="object-cover"
                        />
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-3 pt-8">
                          <p className="text-[10px] md:text-sm md:font-bold text-white ">
                            {g.label}
                          </p>
                          <p className="text-[8px] md:mt-0.5 md:text-xs capitalize text-white/80 line-clamp-1">
                            {g.sport}
                          </p>
                        </div>
                      </>

                    ) : (
                      <>
                        <div
                          className="flex aspect-[4/3] items-center justify-center p-3 text-center text-sm font-bold text-ink"
                          style={{ backgroundColor: g.color }}
                        >
                          {g.label}
                        </div>
                        <div className="p-3">
                          <p className="text-sm font-bold text-ink">
                            {g.label}
                          </p>
                          <p className="mt-1 text-xs capitalize text-muted">
                            {g.sport}
                          </p>
                        </div>
                      </>
                    )}
                  </article>
                ))}
                {galleryHighlights.length === 0 && (
                  <p className="col-span-full rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">
                    Tournament photos and videos will appear here soon.
                  </p>
                )}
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
