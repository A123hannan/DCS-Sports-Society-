import { describe, expect, it } from "vitest";
import { isSignInRequiredPath } from "./PublicContentGate";

describe("isSignInRequiredPath", () => {
  it.each([
    "/",
    "/about",
    "/about/committee/member-id",
    "/champions",
    "/contact",
    "/results",
    "/rules",
    "/schedule",
    "/squads/bscs-5a-m",
    "/sports/football",
  ])("requires sign-in for %s", (pathname) => {
    expect(isSignInRequiredPath(pathname)).toBe(true);
  });

  it.each(["/auth/login", "/admin", "/head", "/scorer", "/rep", "/dashboard"])(
    "does not require sign-in gate for %s",
    (pathname) => {
      expect(isSignInRequiredPath(pathname)).toBe(false);
    }
  );
});
