import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { VideoLightbox } from "./VideoLightbox";

describe("VideoLightbox", () => {
  it("renders a clickable, accessible video preview", () => {
    const markup = renderToStaticMarkup(
      <VideoLightbox
        src="/uploads/highlight.mp4"
        alt="E-Gaming 2025"
        className="relative aspect-[4/3] w-full"
      />,
    );

    expect(markup).toContain('aria-label="Open video: E-Gaming 2025"');
    expect(markup).toContain("cursor-pointer");
    expect(markup).toContain('src="/uploads/highlight.mp4"');
    expect(markup).toContain("loop");
    expect(markup).toContain("autoPlay");
  });
});
