import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  getSports: vi.fn(),
  getAllHeads: vi.fn(),
  createHead: vi.fn(),
  updateHead: vi.fn(),
  deleteHead: vi.fn(),
  hasValidAdminSession: vi.fn(() => true),
}));

vi.mock("@/lib/data", () => ({ getSports: mocks.getSports }));
vi.mock("@/lib/admin-session", () => ({ hasValidAdminSession: mocks.hasValidAdminSession }));
vi.mock("@/lib/heads-store", () => ({
  getAllHeads: mocks.getAllHeads,
  createHead: mocks.createHead,
  updateHead: mocks.updateHead,
  deleteHead: mocks.deleteHead,
}));

import { DELETE, GET, POST, PUT } from "./route";

const head = {
  id: "head-1",
  name: "Cricket Lead",
  sportId: "cricket",
  designation: "Cricket Head",
  image: "/uploads/head.jpg",
  phone: "+92 300 1234567",
  contactEmail: "contact@example.com",
  email: "head.cricket.123@dcs.ntu.edu.pk",
  password: "private-password",
  createdAt: "2026-01-01T00:00:00.000Z",
};
const input = {
  name: "Cricket Lead",
  sportId: "cricket",
  designation: "Cricket Head",
  image: "/uploads/head.jpg",
  phone: "+92 300 1234567",
  contactEmail: "contact@example.com",
};

function jsonRequest(method: string, body: unknown) {
  return new NextRequest("http://localhost/api/admin/heads", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("/api/admin/heads CRUD", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSports.mockReturnValue([{ id: "cricket", name: "Cricket" }]);
    mocks.getAllHeads.mockReturnValue([head]);
    mocks.createHead.mockReturnValue({
      head,
      credentials: { email: head.email, password: head.password },
    });
    mocks.updateHead.mockReturnValue(head);
    mocks.deleteHead.mockReturnValue(true);
  });

  it("creates a head and returns generated credentials only at creation", async () => {
    const response = await POST(jsonRequest("POST", input));
    const result = await response.json();

    expect(response.status).toBe(201);
    expect(result.credentials).toEqual({
      name: "Cricket Lead",
      sportId: "cricket",
      email: head.email,
      password: head.password,
    });
    expect(result.head).not.toHaveProperty("password");
  });

  it("rejects an unsupported sport", async () => {
    const response = await POST(jsonRequest("POST", { ...input, sportId: "unsupported" }));

    expect(response.status).toBe(400);
    expect(mocks.createHead).not.toHaveBeenCalled();
  });

  it("omits passwords from admin list responses", async () => {
    const response = await GET(new NextRequest("http://localhost/api/admin/heads"));
    const result = await response.json();

    expect(response.status).toBe(200);
    expect(result.heads[0].password).toBe(head.password);
    expect(response.headers.get("Cache-Control")).toContain("no-store");
  });

  it("does not disclose head passwords to unauthenticated requests", async () => {
    mocks.hasValidAdminSession.mockReturnValueOnce(false);
    const response = await GET(new NextRequest("http://localhost/api/admin/heads"));

    expect(response.status).toBe(403);
    expect(mocks.getAllHeads).not.toHaveBeenCalled();
  });

  it("updates and deletes the selected head", async () => {
    const update = await PUT(jsonRequest("PUT", { ...input, id: head.id }));
    expect(update.status).toBe(200);
    expect(mocks.updateHead).toHaveBeenCalledWith(head.id, input);

    const deletion = await DELETE(new NextRequest(`http://localhost/api/admin/heads?id=${head.id}`, { method: "DELETE" }));
    expect(deletion.status).toBe(200);
    expect(mocks.deleteHead).toHaveBeenCalledWith(head.id);
  });
});
