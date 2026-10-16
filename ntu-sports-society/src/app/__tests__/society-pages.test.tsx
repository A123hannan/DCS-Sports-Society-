import React from "react";
import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import HomePage from "../page";
import AboutPage from "../about/page";
import ChampionsPage from "../champions/page";
import ContactPage from "../contact/page";

describe("Phase 4: Society Pages Render", () => {
  it("HomePage hides tournament fixtures until the tournament goes live", () => {
    const html = renderToString(<HomePage />);
    expect(html).toContain("Every class plays.");
    expect(html).toContain("Every match is fair.");
    expect(html).toContain("Tournament schedule will be published when the tournament goes live");
    expect(html).not.toContain("The tournament at a glance");
    expect(html).not.toContain("Day 1 matches");
  });

  it("AboutPage renders mission, pillars, and FAQs", () => {
    const html = renderToString(<AboutPage />);
    expect(html).toContain("Sport brings the department together.");
    expect(html).toContain("Executive Committee");
    expect(html).toContain("Frequently Asked Questions");
    expect(html).toContain("Five days, six sports");
  });

  it("ChampionsPage handles missing verified champion data honestly", () => {
    const html = renderToString(<ChampionsPage />);
    expect(html).toContain("Hall of Fame");
    expect(html).toContain("Defending champions");
    expect(html).toContain("No verified champion records have been published yet.");
    expect(html).toContain("Past winners · Men");
    expect(html).toContain("Past winners · Women");
    expect(html).toContain("Most Titles Leaderboard");
  });

  it("ContactPage renders contact options and form", () => {
    const html = renderToString(<ContactPage />);
    expect(html).toContain("Contact NTU Sports Society");
    expect(html).toContain("Official Email");
    expect(html).toContain("Send us a message");
  });
});
