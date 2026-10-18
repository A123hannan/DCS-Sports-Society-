import { randomUUID } from "crypto";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

const MAX_IMAGE_SIZE = 8 * 1024 * 1024;
const IMAGE_FORMATS = {
  "image/jpeg": { extension: "jpg", signature: (bytes: Buffer) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff },
  "image/png": { extension: "png", signature: (bytes: Buffer) => bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  "image/webp": { extension: "webp", signature: (bytes: Buffer) => bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP" },
  "image/gif": { extension: "gif", signature: (bytes: Buffer) => ["GIF87a", "GIF89a"].includes(bytes.toString("ascii", 0, 6)) },
} as const;

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Choose an image file to upload." }, { status: 400 });
    }
    if (file.size === 0 || file.size > MAX_IMAGE_SIZE) {
      return NextResponse.json({ error: "Image must be between 1 byte and 8 MB." }, { status: 413 });
    }

    const format = IMAGE_FORMATS[file.type as keyof typeof IMAGE_FORMATS];
    if (!format) {
      return NextResponse.json({ error: "Only JPG, PNG, WebP, and GIF images are supported." }, { status: 415 });
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    if (!format.signature(bytes)) {
      return NextResponse.json({ error: "The uploaded file does not match its declared image format." }, { status: 415 });
    }

    const fileName = `${randomUUID()}.${format.extension}`;
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (serviceRoleKey && supabaseUrl) {
      const supabase = createClient(supabaseUrl, serviceRoleKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const bucket = process.env.SUPABASE_STORAGE_BUCKET || "sports-society-media";
      const { error } = await supabase.storage.from(bucket).upload(fileName, bytes, {
        contentType: file.type,
        upsert: false,
      });
      if (error) {
        throw new Error(`Could not save image to Supabase Storage: ${error.message}`);
      }

      const { data } = supabase.storage.from(bucket).getPublicUrl(fileName);
      return NextResponse.json({ ok: true, url: data.publicUrl });
    }
    if (serviceRoleKey || process.env.NODE_ENV === "production") {
      return NextResponse.json(
        { error: "Configure NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY for persistent image uploads." },
        { status: 503 }
      );
    }

    const uploadDirectory = path.join(process.cwd(), "public", "uploads");
    await mkdir(uploadDirectory, { recursive: true });
    await writeFile(path.join(uploadDirectory, fileName), bytes, { flag: "wx" });

    return NextResponse.json({ ok: true, url: `/uploads/${fileName}` });
  } catch (error) {
    console.error("Admin image upload failed:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Image upload failed." },
      { status: 500 }
    );
  }
}
