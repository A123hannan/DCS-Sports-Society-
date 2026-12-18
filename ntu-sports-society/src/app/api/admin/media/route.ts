import { randomUUID } from "crypto";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

const MAX_IMAGE_SIZE = 8 * 1024 * 1024;
const MAX_VIDEO_SIZE = 50 * 1024 * 1024;
const IMAGE_FORMATS = {
  "image/jpeg": { extension: "jpg", signature: (bytes: Buffer) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff },
  "image/png": { extension: "png", signature: (bytes: Buffer) => bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  "image/webp": { extension: "webp", signature: (bytes: Buffer) => bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP" },
  "image/gif": { extension: "gif", signature: (bytes: Buffer) => ["GIF87a", "GIF89a"].includes(bytes.toString("ascii", 0, 6)) },
} as const;
const VIDEO_FORMATS = {
  "video/mp4": {
    extension: "mp4",
    signature: (bytes: Buffer) => bytes.length >= 12 && bytes.toString("ascii", 4, 8) === "ftyp",
  },
  "video/webm": {
    extension: "webm",
    signature: (bytes: Buffer) => bytes.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3])),
  },
} as const;

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Choose an image or video file to upload." }, { status: 400 });
    }
    const isVideo = file.type.startsWith("video/");
    const maxSize = isVideo ? MAX_VIDEO_SIZE : MAX_IMAGE_SIZE;
    if (file.size === 0 || file.size > maxSize) {
      return NextResponse.json(
        { error: isVideo ? "Video must be between 1 byte and 50 MB." : "Image must be between 1 byte and 8 MB." },
        { status: 413 }
      );
    }

    const format =
      IMAGE_FORMATS[file.type as keyof typeof IMAGE_FORMATS] ??
      VIDEO_FORMATS[file.type as keyof typeof VIDEO_FORMATS];
    if (!format) {
      return NextResponse.json({ error: "Only JPG, PNG, WebP, GIF, MP4, and WebM files are supported." }, { status: 415 });
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    if (!format.signature(bytes)) {
      return NextResponse.json({
        error: isVideo
          ? "The uploaded file does not match its declared video format."
          : "The uploaded file does not match its declared image format.",
      }, { status: 415 });
    }

    const fileName = `${randomUUID()}.${format.extension}`;
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (serviceRoleKey && supabaseUrl) {
      const supabase = createClient(supabaseUrl, serviceRoleKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const bucket = process.env.SUPABASE_STORAGE_BUCKET || "sports-society-media";
      let { error } = await supabase.storage.from(bucket).upload(fileName, bytes, {
        contentType: file.type,
        upsert: false,
      });
      if (error && /bucket.*not found|not found/i.test(error.message)) {
        await supabase.storage.createBucket(bucket, {
          public: true,
          fileSizeLimit: MAX_VIDEO_SIZE,
        });
        ({ error } = await supabase.storage.from(bucket).upload(fileName, bytes, {
          contentType: file.type,
          upsert: false,
        }));
      }
      if (error) {
        throw new Error(`Could not save media to Supabase Storage: ${error.message}`);
      }

      const { data } = supabase.storage.from(bucket).getPublicUrl(fileName);
      return NextResponse.json({ ok: true, url: data.publicUrl });
    }
    if (serviceRoleKey || process.env.NODE_ENV === "production") {
      return NextResponse.json(
        { error: "Configure NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY for persistent media uploads." },
        { status: 503 }
      );
    }

    const uploadDirectory = path.join(process.cwd(), "public", "uploads");
    await mkdir(uploadDirectory, { recursive: true });
    await writeFile(path.join(uploadDirectory, fileName), bytes, { flag: "wx" });

    return NextResponse.json({ ok: true, url: `/uploads/${fileName}` });
  } catch (error) {
    console.error("Admin media upload failed:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Media upload failed." },
      { status: 500 }
    );
  }
}
