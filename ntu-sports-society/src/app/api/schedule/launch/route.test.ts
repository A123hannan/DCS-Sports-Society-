import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  activateScheduledTournamentIfDue: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/scheduled-tournament-launch", () => ({
  activateScheduledTournamentIfDue: mocks.activateScheduledTournamentIfDue,
}));
vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}));

import { POST } from "./route";

describe("POST /api/schedule/launch", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("waits while the scheduled launch time is still in the future", async () => {
    mocks.activateScheduledTournamentIfDue.mockResolvedValue({
      status: "upcoming",
      launched: false,
      pending: true,
    });

    const response = await POST();

    expect(response.status).toBe(202);
    await expect(response.json()).resolves.toMatchObject({
      ok: true,
      status: "upcoming",
      launched: false,
    });
  });

  it("revalidates the public site after scheduled activation", async () => {
    mocks.activateScheduledTournamentIfDue.mockResolvedValue({
      status: "live",
      launched: true,
    });

    const response = await POST();

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      ok: true,
      status: "live",
      launched: true,
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it("returns an explicit conflict when the schedule cannot be published", async () => {
    mocks.activateScheduledTournamentIfDue.mockResolvedValue({
      status: "upcoming",
      launched: false,
      error: "Generate and validate the tournament schedule before it can launch.",
    });

    const response = await POST();

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toMatchObject({
      ok: false,
      error: "Generate and validate the tournament schedule before it can launch.",
    });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});
