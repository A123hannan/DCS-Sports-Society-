"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { SquadViewer } from "@/components/tournament/SquadViewer";

function SquadsPageContent() {
  const searchParams = useSearchParams();
  const team = searchParams.get("team") || "bscs-5a-m";
  const sport = searchParams.get("sport") || "football";

  return <SquadViewer initialTeamId={team} initialSportId={sport} />;
}

export default function SquadsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-16 text-center text-sm text-muted">
          Loading squad rosters...
        </div>
      }
    >
      <SquadsPageContent />
    </Suspense>
  );
}
