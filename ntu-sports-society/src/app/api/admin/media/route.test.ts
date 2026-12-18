import { afterEach, describe, expect, it, vi } from "vitest";

const { mkdir, writeFile } = vi.hoisted(() => ({
  mkdir: vi.fn(),
  writeFile: vi.fn(),
}));
const { upload, getPublicUrl, createBucket } = vi.hoisted(() => ({
  upload: vi.fn(),
  getPublicUrl: vi.fn(),
  createBucket: vi.fn(),
}));

vi.mock("fs/promises", () => ({ mkdir, writeFile }));
vi.mock("crypto", () => ({ randomUUID: () => "test-upload-id" }));
vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(() => ({
    storage: {
      createBucket,
      from: vi.fn(() => ({ upload, getPublicUrl })),
    },
  })),
}));

import { NextRequest } from "next/server";
import { POST } from "./route";

describe("POST /api/admin/media", () => {
  afterEach(() => {
    mkdir.mockReset();
    writeFile.mockReset();
    upload.mockReset();
    getPublicUrl.mockReset();
    createBucket.mockReset();
    vi.unstubAllEnvs();
  });

  it("stores valid image uploads under a generated public URL", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    const formData = new FormData();
    formData.set("file", new File([Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], "member.png", {
      type: "image/png",
    }));

    const response = await POST(new NextRequest("http://localhost/api/admin/media", {
      method: "POST",
      body: formData,
    }));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      ok: true,
      url: "/uploads/test-upload-id.png",
    });
    expect(mkdir).toHaveBeenCalledOnce();
    expect(writeFile).toHaveBeenCalledOnce();
    expect(writeFile.mock.calls[0][2]).toMatchObject({ flag: "wx" });
  });

  it("stores production uploads in the configured Supabase Storage bucket", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "server-only-key");
    upload.mockResolvedValue({ error: null });
    getPublicUrl.mockReturnValue({ data: { publicUrl: "https://cdn.example/member.png" } });

    const formData = new FormData();
    formData.set("file", new File([Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], "member.png", {
      type: "image/png",
    }));

    const response = await POST(new NextRequest("http://localhost/api/admin/media", {
      method: "POST",
      body: formData,
    }));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      ok: true,
      url: "https://cdn.example/member.png",
    });
    expect(upload).toHaveBeenCalledOnce();
    expect(upload.mock.calls[0][0]).toBe("test-upload-id.png");
    expect(mkdir).not.toHaveBeenCalled();
  });

  it("auto-creates the Supabase Storage bucket if missing on first upload", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "server-only-key");
    upload
      .mockResolvedValueOnce({ error: { message: "Bucket not found" } })
      .mockResolvedValueOnce({ error: null });
    createBucket.mockResolvedValue({ data: { name: "sports-society-media" }, error: null });
    getPublicUrl.mockReturnValue({ data: { publicUrl: "https://cdn.example/member.png" } });

    const formData = new FormData();
    formData.set("file", new File([Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], "member.png", {
      type: "image/png",
    }));

    const response = await POST(new NextRequest("http://localhost/api/admin/media", {
      method: "POST",
      body: formData,
    }));

    expect(response.status).toBe(200);
    expect(createBucket).toHaveBeenCalledWith("sports-society-media", {
      public: true,
      fileSizeLimit: 50 * 1024 * 1024,
    });
    expect(upload).toHaveBeenCalledTimes(2);
  });

  it("stores valid MP4 video uploads under a generated public URL", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    const formData = new FormData();
    formData.set("file", new File([
      Uint8Array.from([0, 0, 0, 0, 0x66, 0x74, 0x79, 0x70, 0, 0, 0, 0]),
    ], "highlight.mp4", { type: "video/mp4" }));

    const response = await POST(new NextRequest("http://localhost/api/admin/media", {
      method: "POST",
      body: formData,
    }));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      ok: true,
      url: "/uploads/test-upload-id.mp4",
    });
    expect(writeFile).toHaveBeenCalledOnce();
  });

  it("does not fall back to ephemeral local storage in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");

    const formData = new FormData();
    formData.set("file", new File([Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], "member.png", {
      type: "image/png",
    }));

    const response = await POST(new NextRequest("http://localhost/api/admin/media", {
      method: "POST",
      body: formData,
    }));

    expect(response.status).toBe(503);
    expect(mkdir).not.toHaveBeenCalled();
    expect(writeFile).not.toHaveBeenCalled();
  });

  it("rejects files with an unsupported or forged image type", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const formData = new FormData();
    formData.set("file", new File(["not an image"], "member.png", { type: "image/png" }));

    const response = await POST(new NextRequest("http://localhost/api/admin/media", {
      method: "POST",
      body: formData,
    }));

    expect(response.status).toBe(415);
    await expect(response.json()).resolves.toMatchObject({
      error: "The uploaded file does not match its declared image format.",
    });
    expect(writeFile).not.toHaveBeenCalled();
  });

  it("rejects video uploads that do not match their declared format", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const formData = new FormData();
    formData.set("file", new File(["not a video"], "highlight.mp4", { type: "video/mp4" }));

    const response = await POST(new NextRequest("http://localhost/api/admin/media", {
      method: "POST",
      body: formData,
    }));

    expect(response.status).toBe(415);
    await expect(response.json()).resolves.toMatchObject({
      error: "The uploaded file does not match its declared video format.",
    });
    expect(writeFile).not.toHaveBeenCalled();
  });
});
