import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/schedule",
}));

import SchedulePage from "../schedule/page";
import ResultsPage from "../results/page";
import { SquadViewer } from "@/components/tournament/SquadViewer";

describe("Phase 5: Tournament Pages Render", () => {
  it("SchedulePage waits for the administrator-published schedule", () => {
    const html = renderToString(<SchedulePage />);
    expect(html).toContain("Loading tournament schedule...");
    expect(html).not.toContain("Day 1 · Men");
  });

  it("SquadViewer keeps schedule subscriptions hidden before the tournament goes live", () => {
    const html = renderToString(
      <SquadViewer initialTeamId="bscs-5a-m" initialSportId="football" />
    );
    expect(html).toContain("Tournament Squads");
    expect(html).toContain("Captain");
    expect(html).toContain("Vice-Captain");
    expect(html).not.toContain("Subscribe to iCal");
  });

  it("ResultsPage waits for the live tournament results endpoint", () => {
    const html = renderToString(<ResultsPage />);
    expect(html).toContain("Loading tournament results...");
  });
});
