import { expect, test } from "@playwright/test";

const routes = [
  "/",
  "/about",
  "/squads",
  "/squads/bscs-5a-m",
  "/schedule",
  "/results",
  "/rules",
  "/champions",
  "/contact",
  "/sports/cricket",
  "/dashboard",
  "/rep",
  "/head",
  "/scorer",
  "/admin",
  "/auth/login",
  "/auth/signup",
  "/styleguide",
];

const adminOnlyRoutes = new Set(["/admin", "/rep", "/scorer"]);

test("all pages stay within the viewport at supported screen widths", async ({ page }) => {
  test.setTimeout(180_000);

  const adminCookie = {
    name: "ntu_session",
    value: Buffer.from(
      JSON.stringify({
        email: "viewport.admin@example.invalid",
        role: "admin",
        name: "Viewport Test Admin",
      }),
    ).toString("base64"),
    url: "http://localhost:3000",
    sameSite: "Lax" as const,
  };
  const headCookie = {
    name: "ntu_session",
    value: Buffer.from(
      JSON.stringify({
        email: "head.viewport@example.invalid",
        role: "head",
        name: "Viewport Test Head",
        headId: "head-viewport",
      }),
    ).toString("base64"),
    url: "http://localhost:3000",
    sameSite: "Lax" as const,
  };

  for (const width of [360, 390, 768, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });

    for (const route of routes) {
      if (adminOnlyRoutes.has(route)) {
        await page.context().addCookies([adminCookie]);
      } else if (route === "/head") {
        await page.context().addCookies([headCookie]);
      } else {
        await page.context().clearCookies();
      }
      await page.goto(route, { waitUntil: "domcontentloaded" });
      if (route === "/schedule") {
        await page.waitForFunction(
          () => !document.body.innerText.includes("Loading tournament schedule..."),
          null,
          { timeout: 30_000 },
        );
      } else if (route === "/results") {
        await page.waitForFunction(
          () => !document.body.innerText.includes("Loading tournament results..."),
          null,
          { timeout: 30_000 },
        );
      } else if (route === "/dashboard") {
        await page.waitForTimeout(500);
      } else if (adminOnlyRoutes.has(route)) {
        await page.waitForTimeout(700);
      }
      await page.waitForTimeout(150);

      const documentWidth = await page.evaluate(
        () => document.documentElement.scrollWidth,
      );
      expect(documentWidth, `${route} at ${width}px`).toBeLessThanOrEqual(width);
    }
  }
});
