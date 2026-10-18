import { expect, test } from "@playwright/test";

test("admin dashboard tabs fit phone, tablet, and desktop screens", async ({ page }) => {
  test.setTimeout(90_000);

  const adminCookie = {
    name: "ntu_session",
    value: Buffer.from(
      JSON.stringify({
        email: "responsive.admin@example.invalid",
        role: "admin",
        name: "Responsive Test Admin",
        iat: Date.now(),
      }),
    ).toString("base64"),
    url: "http://localhost:3000",
    sameSite: "Lax" as const,
  };
  await page.context().addCookies([adminCookie]);
  await page.goto("/admin");
  await expect(page.getByRole("button", { name: /Tournament Status/ })).toBeVisible({
    timeout: 30_000,
  });

  const tabs = [
    /Tournament Status/,
    /Class Pool/,
    /Class Reps/,
    /Matches & Assignments|Draft Schedule & Assignments/,
    /Umpires & Scorers/,
    /Sports Heads/,
    /Rules & Directives/,
    /Announcements/,
    /About & Committee/,
    /Contact Details/,
    /Squads & Rosters/,
    /Champions & Roll/,
    /Gala Moments & Photos/,
  ];

  for (const width of [360, 390, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    for (const tab of tabs) {
      const button = page.getByRole("button", { name: tab }).first();
      await button.click();
      const documentWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(documentWidth, `admin tab ${tab} at ${width}px`).toBeLessThanOrEqual(width);
    }
  }
});
