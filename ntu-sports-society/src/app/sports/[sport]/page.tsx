import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getClasses, getSports } from "@/lib/data";
import { loadPortalContentAsync } from "@/lib/content-store";
import { getStoredMatchesAsync } from "@/lib/schedule-store";
import { SportBadge } from "@/components/ui/SportBadge";
import { GenderTag } from "@/components/ui/GenderTag";
import { StatusPill } from "@/components/ui/StatusPill";
import { Card } from "@/components/ui/Card";
import { ResponsiveTable } from "@/components/ui/ResponsiveTable";
import { formatTime12Hour } from "@/lib/scheduler";

export const dynamic = "force-dynamic";

export function generateStaticParams() {
  const sports = getSports();
  return sports.map((s) => ({ sport: s.id }));
}

export default async function SportDetailPage({
  params,
}: {
  params: Promise<{ sport: string }>;
}) {
  const { sport: sportSlug } = await params;
  const sports = getSports();
  const currentSport = sports.find((s) => s.id === sportSlug);

  if (!currentSport) {
    notFound();
  }

  const tournament = (await loadPortalContentAsync()).tournament;
  const allMatches = tournament.status === "live" ? await getStoredMatchesAsync() : [];
  const classes = getClasses();
  const classMap = new Map(classes.map((c) => [c.id, c.name]));

  const sportMatches = allMatches
    .filter((m) => m.sportId === currentSport.id)
    .slice(0, 12);

  const getTeamName = (teamId: string | null) => {
    if (!teamId) return "TBD";
    const base = teamId.replace(/-[mf]$/, "");
    return classMap.get(base) || base.toUpperCase();
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-10">
      {/* Sport Hero */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <SportBadge sportId={currentSport.id} size="lg" />
          <span className="text-xs font-bold text-muted uppercase tracking-wider">
            Tournament Specification
          </span>
        </div>
        <h1 className="font-display text-4xl font-extrabold tracking-tight text-ink sm:text-5xl">
          {currentSport.name} Tournament
        </h1>
        <p className="text-base text-muted max-w-2xl leading-relaxed">
          Official single-elimination tournament rules, venue locations, and schedule
          fixtures for both men&apos;s and women&apos;s department divisions.
        </p>
      </div>

      {/* Rules & Specifications Grid */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <div className="text-xs font-bold uppercase tracking-wider text-muted">
            Match Duration
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-ink">
            {currentSport.minutes} minutes
          </div>
          <div className="mt-1 text-xs text-muted">Fixed official timing</div>
        </Card>

        <Card className="p-5">
          <div className="text-xs font-bold uppercase tracking-wider text-muted">
            Transition Buffer
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-ink">
            {currentSport.buffer} minutes
          </div>
          <div className="mt-1 text-xs text-muted">Between consecutive matches</div>
        </Card>

        <Card className="p-5">
          <div className="text-xs font-bold uppercase tracking-wider text-muted">
            Format
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-ink">
            Knockout
          </div>
          <div className="mt-1 text-xs text-muted">Single elimination with byes</div>
        </Card>

        <Card className="p-5">
          <div className="text-xs font-bold uppercase tracking-wider text-muted">
            Rest Rule
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-primary">
            60 min min.
          </div>
          <div className="mt-1 text-xs text-muted">Mandatory team rest gap</div>
        </Card>
      </div>

      {/* Venues Overview */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-center justify-between mb-3 border-b border-surface-alt pb-2">
            <h3 className="font-display text-lg font-bold text-ink">
              Men&apos;s Venues
            </h3>
            <GenderTag gender="male" size="sm" />
          </div>
          <div className="space-y-2">
            {currentSport.venues.male.map((v) => (
              <div
                key={v.id}
                className="flex items-center justify-between rounded-xl bg-surface-alt p-3 text-xs font-bold text-ink"
              >
                <span>{v.name}</span>
                <span className="font-mono text-muted">{v.id}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between mb-3 border-b border-surface-alt pb-2">
            <h3 className="font-display text-lg font-bold text-ink">
              Women&apos;s Venues
            </h3>
            <GenderTag gender="female" size="sm" />
          </div>
          <div className="space-y-2">
            {currentSport.venues.female.map((v) => (
              <div
                key={v.id}
                className="flex items-center justify-between rounded-xl bg-surface-alt p-3 text-xs font-bold text-ink"
              >
                <span>{v.name}</span>
                <span className="font-mono text-muted">{v.id}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Featured Fixtures */}
      {tournament.status === "live" && <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold text-ink">
            {currentSport.name} Fixtures
          </h2>
          <Link
            href={`/schedule?sport=${currentSport.id}`}
            className="text-xs font-bold text-primary hover:underline"
          >
            Open full interactive schedule →
          </Link>
        </div>

        <Card className="overflow-hidden p-0 shadow-sm">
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
                header: "Category",
                cell: (row) => <GenderTag gender={row.gender} size="sm" />,
              },
              {
                header: "Match",
                cell: (row) => (
                  <span className="font-semibold text-ink">
                    {getTeamName(row.home)}{" "}
                    <span className="font-normal text-muted">vs</span>{" "}
                    {getTeamName(row.away)}
                  </span>
                ),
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
            data={sportMatches}
            keyExtractor={(row) => row.id}
          />
        </Card>
      </section>}
    </div>
  );
}
