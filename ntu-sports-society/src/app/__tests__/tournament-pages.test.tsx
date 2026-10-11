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
  it("SchedulePage renders schedule heading and filters", () => {
    const html = renderToString(<SchedulePage />);
    expect(html).toContain("Match schedule");
    expect(html).toContain("Tournament Day");
    expect(html).toContain("Tournament Category");
  });

  it("SquadViewer renders squad card, roster, and aside", () => {
    const html = renderToString(
      <SquadViewer initialTeamId="bscs-5a-m" initialSportId="football" />
    );
    expect(html).toContain("Tournament Squads");
    expect(html).toContain("Captain");
    expect(html).toContain("Vice-Captain");
    expect(html).toContain("Subscribe to iCal");
  });

  it("ResultsPage renders bracket and live match banner", () => {
    const html = renderToString(<ResultsPage />);
    expect(html).toContain("Results and brackets");
    expect(html).toContain("Live");
    expect(html).toContain("Latest results");
  });
});
