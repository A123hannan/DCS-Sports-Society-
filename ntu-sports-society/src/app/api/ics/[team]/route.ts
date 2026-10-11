import { NextRequest, NextResponse } from "next/server";
import { getMatches, getSports, getVenues } from "@/lib/data";

function formatIcsDate(day: number, minutesFromMidnight: number): string {
  // 5-day tournament anchored in 2026, Day 1 = 2026-10-12
  const baseDate = new Date(Date.UTC(2026, 9, 11 + day)); // 2026-10-12 for day 1
  const hours = Math.floor(minutesFromMidnight / 60);
  const mins = minutesFromMidnight % 60;
  baseDate.setUTCHours(hours, mins, 0, 0);

  return baseDate.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ team: string }> }
) {
  const { team } = await params;
  const teamId = team.toLowerCase();

  const allMatches = getMatches();
  const sports = getSports();
  const venues = getVenues();

  const sportsMap = new Map(sports.map((s) => [s.id, s.name]));
  const venueMap = new Map(venues.map((v) => [v.id, v.name]));

  const teamMatches = allMatches.filter(
    (m) =>
      m.venueId &&
      (m.home?.toLowerCase() === teamId || m.away?.toLowerCase() === teamId)
  );

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//NTU Sports Society//Tournament Schedule//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:NTU Sports - ${team.toUpperCase()}`,
    "X-WR-TIMEZONE:Asia/Karachi",
  ];

  for (const m of teamMatches) {
    const sportName = sportsMap.get(m.sportId) || m.sportId;
    const venueName = venueMap.get(m.venueId) || m.venueId;
    const opponent =
      m.home?.toLowerCase() === teamId ? m.away || "TBD" : m.home || "TBD";

    lines.push(
      "BEGIN:VEVENT",
      `UID:match-${m.id}@sports.ntu.edu.pk`,
      `DTSTAMP:${formatIcsDate(1, 600)}`,
      `DTSTART:${formatIcsDate(m.day, m.start)}`,
      `DTEND:${formatIcsDate(m.day, m.end)}`,
      `SUMMARY:${sportName} vs ${opponent.toUpperCase()} (${m.roundName})`,
      `DESCRIPTION:NTU Sports Society Tournament 2026\\nMatch ID: ${m.id}\\nSport: ${sportName}\\nRound: ${m.roundName}\\nStatus: ${m.status}`,
      `LOCATION:${venueName}`,
      "STATUS:CONFIRMED",
      "END:VEVENT"
    );
  }

  lines.push("END:VCALENDAR");
  const icsBody = lines.join("\r\n");

  return new NextResponse(icsBody, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${teamId}-schedule.ics"`,
      "Cache-Control": "public, max-age=3600",
    },
  });
}
