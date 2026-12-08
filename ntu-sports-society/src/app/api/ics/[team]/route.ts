import { NextRequest, NextResponse } from "next/server";
import { getSports, getVenues } from "@/lib/data";
import { loadPortalContentAsync } from "@/lib/content-store";
import { getStoredMatchesAsync } from "@/lib/schedule-store";

function formatIcsDate(startDate: string, day: number, minutesFromMidnight: number): string {
  const tournamentDay = new Date(`${startDate}T00:00:00.000Z`);
  tournamentDay.setUTCDate(tournamentDay.getUTCDate() + day - 1);
  const utcTimestamp = tournamentDay.getTime() + (minutesFromMidnight - 300) * 60_000;
  return new Date(utcTimestamp).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ team: string }> }
) {
  const { team } = await params;
  const teamId = team.toLowerCase();

  const tournament = (await loadPortalContentAsync()).tournament;
  if (tournament.status !== "live") {
    return NextResponse.json({ error: "Tournament schedule is not published." }, { status: 404 });
  }

  const allMatches = await getStoredMatchesAsync();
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
      `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")}`,
      `DTSTART:${formatIcsDate(tournament.startDate, m.day, m.start)}`,
      `DTEND:${formatIcsDate(tournament.startDate, m.day, m.end)}`,
      `SUMMARY:${sportName} vs ${opponent.toUpperCase()} (${m.roundName})`,
      `DESCRIPTION:NTU Sports Society ${tournament.name}\\nMatch ID: ${m.id}\\nSport: ${sportName}\\nRound: ${m.roundName}\\nStatus: ${m.status}`,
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
      "Cache-Control": "no-store",
    },
  });
}
