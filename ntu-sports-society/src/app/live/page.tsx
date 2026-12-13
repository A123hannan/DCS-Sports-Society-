import React from "react";
import { LiveMatchesBroadcast } from "@/components/tournament/LiveMatchesBroadcast";

export default function LivePage() {
  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
      <header>
        <p className="text-sm font-bold uppercase tracking-wide text-primary">
          DCS Sports Society
        </p>
        <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
          Live Matches
        </h1>
        <p className="mt-2 max-w-2xl text-muted">
          Follow every active match and its latest score. This page refreshes automatically.
        </p>
      </header>
      <LiveMatchesBroadcast fullPage />
    </main>
  );
}
