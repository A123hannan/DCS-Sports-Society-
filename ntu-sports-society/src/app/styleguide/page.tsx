"use client";

import React, { useState } from "react";
import { SportBadge } from "@/components/ui/SportBadge";
import { GenderTag } from "@/components/ui/GenderTag";
import { SampleTag } from "@/components/ui/SampleTag";
import { NoteCallout } from "@/components/ui/NoteCallout";
import { StatusPill } from "@/components/ui/StatusPill";
import { Chip, ChipRow } from "@/components/ui/Chip";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import { Medal } from "@/components/ui/Medal";
import { ScoreStepper } from "@/components/ui/ScoreStepper";
import { ResponsiveTable } from "@/components/ui/ResponsiveTable";

export default function StyleguidePage() {
  const [activeChip, setActiveChip] = useState("all");
  const [scoreHome, setScoreHome] = useState(2);
  const [scoreAway, setScoreAway] = useState(1);

  const sports = [
    "cricket",
    "football",
    "basketball",
    "badminton",
    "tugofwar",
    "tabletennis",
  ];

  const sampleTableData = [
    {
      id: "M01",
      sport: "cricket",
      teams: "BSCS 3A vs SE 3B",
      time: "10:00 - 10:40",
      venue: "Cricket Ground A",
      status: "finished" as const,
    },
    {
      id: "M02",
      sport: "football",
      teams: "AI 1A vs CET 1A",
      time: "10:45 - 11:15",
      venue: "Pitch 1",
      status: "live" as const,
    },
    {
      id: "M03",
      sport: "badminton",
      teams: "Winner M01 vs SE 5A",
      time: "11:45 - 12:05",
      venue: "Court 2",
      status: "scheduled" as const,
      provisional: true,
    },
  ];

  return (
    <div className="min-h-screen bg-bg py-10 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-12">
        {/* Header */}
        <div className="border-b border-line pb-6">
          <div className="flex items-center gap-3">
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
              NTU Sports Society UI Kit & Tokens
            </h1>
            <SampleTag label="Styleguide" />
          </div>
          <p className="mt-2 text-base text-muted">
            Living component library, color tokens, and responsive primitives used across public and dashboard routes.
          </p>
        </div>

        {/* Section 1: Color Tokens */}
        <section className="space-y-4">
          <h2 className="font-display text-xl font-bold text-ink">1. Core Color Tokens</h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6">
            <div className="rounded-xl border border-line bg-surface p-3 text-center">
              <div className="mx-auto h-12 w-full rounded-lg bg-primary mb-2 shadow-inner" />
              <div className="text-xs font-bold text-ink">Primary</div>
              <div className="text-[11px] text-muted">#0B7A5E</div>
            </div>
            <div className="rounded-xl border border-line bg-surface p-3 text-center">
              <div className="mx-auto h-12 w-full rounded-lg bg-primary-soft mb-2 border border-primary/20" />
              <div className="text-xs font-bold text-ink">Primary Soft</div>
              <div className="text-[11px] text-muted">#E2F3EC</div>
            </div>
            <div className="rounded-xl border border-line bg-surface p-3 text-center">
              <div className="mx-auto h-12 w-full rounded-lg bg-[#FFF6E3] mb-2 border border-[#E7CE97]" />
              <div className="text-xs font-bold text-ink">Rest Alert</div>
              <div className="text-[11px] text-muted">#FFF6E3</div>
            </div>
            <div className="rounded-xl border border-line bg-surface p-3 text-center">
              <div className="mx-auto h-12 w-full rounded-lg bg-surface mb-2 border border-line" />
              <div className="text-xs font-bold text-ink">Surface</div>
              <div className="text-[11px] text-muted">#FFFFFF</div>
            </div>
            <div className="rounded-xl border border-line bg-surface p-3 text-center">
              <div className="mx-auto h-12 w-full rounded-lg bg-surface-alt mb-2 border border-line" />
              <div className="text-xs font-bold text-ink">Surface Alt</div>
              <div className="text-[11px] text-muted">#F1F5F2</div>
            </div>
            <div className="rounded-xl border border-line bg-surface p-3 text-center">
              <div className="mx-auto h-12 w-full rounded-lg bg-ink mb-2" />
              <div className="text-xs font-bold text-white">Ink</div>
              <div className="text-[11px] text-muted">#0F2A24</div>
            </div>
          </div>
        </section>

        {/* Section 2: Sport Badges */}
        <section className="space-y-4">
          <h2 className="font-display text-xl font-bold text-ink">2. Sport Badges & Categories</h2>
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface p-5">
            {sports.map((s) => (
              <SportBadge key={s} sportId={s} size="md" />
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <GenderTag gender="male" />
            <GenderTag gender="female" />
            <SampleTag />
            <SampleTag label="Mock Roster" />
            <Medal rank={1} />
            <Medal rank={2} />
            <Medal rank={3} />
          </div>
        </section>

        {/* Section 3: Status Pills */}
        <section className="space-y-4">
          <h2 className="font-display text-xl font-bold text-ink">3. Match Status Pills</h2>
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface p-5">
            <StatusPill status="scheduled" />
            <StatusPill status="live" />
            <StatusPill status="finished" />
            <StatusPill status="postponed" />
            <StatusPill status="scheduled" provisional={true} />
          </div>
        </section>

        {/* Section 4: Buttons & Steppers */}
        <section className="space-y-4">
          <h2 className="font-display text-xl font-bold text-ink">4. Interactive Controls (44px min tap target)</h2>
          <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-surface p-5">
            <Button variant="primary">Primary Action</Button>
            <Button variant="secondary">Secondary Action</Button>
            <Button variant="outline">Outline Button</Button>
            <Button variant="danger">Danger Button</Button>
            <Button variant="primary" loading>Loading...</Button>
          </div>

          <div className="flex flex-wrap items-center gap-8 rounded-2xl border border-line bg-surface p-5">
            <ScoreStepper
              label="BSCS 3A (Home)"
              value={scoreHome}
              onChange={setScoreHome}
            />
            <span className="font-display text-2xl font-black text-muted">:</span>
            <ScoreStepper
              label="SE 3B (Away)"
              value={scoreAway}
              onChange={setScoreAway}
            />
          </div>
        </section>

        {/* Section 5: Chips & ChipRow */}
        <section className="space-y-4">
          <h2 className="font-display text-xl font-bold text-ink">5. Chips & Filters (Horizontal Scrolling)</h2>
          <ChipRow label="Sport filters">
            <Chip
              active={activeChip === "all"}
              onClick={() => setActiveChip("all")}
              count={360}
            >
              All Matches
            </Chip>
            {sports.map((s) => (
              <Chip
                key={s}
                active={activeChip === s}
                onClick={() => setActiveChip(s)}
                count={60}
              >
                {s.charAt(0).toUpperCase() + s.slice(1)}
              </Chip>
            ))}
          </ChipRow>
        </section>

        {/* Section 6: Note Callout */}
        <section className="space-y-4">
          <h2 className="font-display text-xl font-bold text-ink">6. Note Callouts</h2>
          <NoteCallout
            title="Rest rule between matches (Default 60 min)"
            variant="rest"
          >
            Players representing their class in multiple sports are guaranteed a minimum of 60 minutes rest between concluding one fixture and starting the next.
          </NoteCallout>
          <NoteCallout
            title="Schedule Check — Engine Verified"
            variant="info"
          >
            360 matches validated against rules H1 (no player double-booking), H2 (rest gap), H3 (venue capacity), H4 (day window), and F1 (feeder sequencing).
          </NoteCallout>
        </section>

        {/* Section 7: Responsive Table */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-ink">7. Responsive Table (Stacks as Cards &lt; 720px)</h2>
            <span className="text-xs text-muted">Resize browser window to test</span>
          </div>
          <Card>
            <ResponsiveTable
              columns={[
                { header: "Match ID", accessorKey: "id" },
                {
                  header: "Sport",
                  cell: (row) => <SportBadge sportId={row.sport} size="sm" />,
                },
                { header: "Teams", accessorKey: "teams" },
                { header: "Time", accessorKey: "time" },
                { header: "Venue", accessorKey: "venue" },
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
              data={sampleTableData}
              keyExtractor={(row) => row.id}
            />
          </Card>
        </section>

        {/* Section 8: Cards */}
        <section className="space-y-4">
          <h2 className="font-display text-xl font-bold text-ink">8. Card Container</h2>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <Card hover>
              <CardHeader>
                <CardTitle>Upcoming Fixture Card</CardTitle>
                <SportBadge sportId="football" size="sm" />
              </CardHeader>
              <p className="text-sm text-muted mb-4">
                Cards feature soft border lines, subtle shadows, and smooth hover elevation effects on desktop.
              </p>
              <Button variant="secondary" size="sm">
                View Fixture Details
              </Button>
            </Card>

            <Card hover>
              <CardHeader>
                <CardTitle>Defending Champion</CardTitle>
                <Medal rank={1} />
              </CardHeader>
              <p className="text-sm text-muted mb-4">
                Displays past winners and hall of fame tournament records with verified classes.
              </p>
              <Button variant="outline" size="sm">
                Browse Roll of Honour
              </Button>
            </Card>
          </div>
        </section>
      </div>
    </div>
  );
}
