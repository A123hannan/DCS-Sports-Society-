import React from "react";
import { getTeams } from "@/lib/data";
import { SquadViewer } from "@/components/tournament/SquadViewer";

export function generateStaticParams() {
  const teams = getTeams();
  return teams.map((t) => ({ team: t.id }));
}

export default async function TeamSquadPage({
  params,
}: {
  params: Promise<{ team: string }>;
}) {
  const { team } = await params;
  return <SquadViewer initialTeamId={team} />;
}
