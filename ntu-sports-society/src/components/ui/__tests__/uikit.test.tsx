import React from "react";
import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { SportBadge } from "../SportBadge";
import { GenderTag } from "../GenderTag";
import { SampleTag } from "../SampleTag";
import { StatusPill } from "../StatusPill";
import { Button } from "../Button";
import { NoteCallout } from "../NoteCallout";

describe("UI Kit Primitives", () => {
  it("SportBadge renders label and icon", () => {
    const html = renderToString(<SportBadge sportId="cricket" />);
    expect(html).toContain("Cricket");
    expect(html).toContain("🏏");
  });

  it("GenderTag renders Men and Women correctly", () => {
    const maleHtml = renderToString(<GenderTag gender="male" />);
    expect(maleHtml).toContain("Men");
    const femaleHtml = renderToString(<GenderTag gender="female" />);
    expect(femaleHtml).toContain("Women");
  });

  it("SampleTag clearly identifies unverified sample data", () => {
    const html = renderToString(<SampleTag />);
    expect(html).toContain("Sample data");
    expect(html).toContain("not been verified");
    expect(html).not.toContain("🏆");
  });

  it("StatusPill renders provisional and finished states", () => {
    const finishedHtml = renderToString(<StatusPill status="finished" />);
    expect(finishedHtml).toContain("Finished");
    const provHtml = renderToString(<StatusPill status="scheduled" provisional={true} />);
    expect(provHtml).toContain("Provisional");
  });

  it("Button renders with 44px min tap target styles", () => {
    const html = renderToString(<Button>Click Me</Button>);
    expect(html).toContain("min-h-[44px]");
    expect(html).toContain("Click Me");
  });

  it("NoteCallout renders with note role", () => {
    const html = renderToString(
      <NoteCallout title="Rest Alert" variant="rest">
        60 minutes rest
      </NoteCallout>
    );
    expect(html).toContain("Rest Alert");
    expect(html).toContain("60 minutes rest");
    expect(html).toContain('role="note"');
  });
});
