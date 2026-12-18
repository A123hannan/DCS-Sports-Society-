import { createClient } from "@supabase/supabase-js";
import fs from "fs";
import path from "path";

// Load .env.local if not already loaded
const envPath = path.join(process.cwd(), ".env.local");
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, "utf-8");
  for (const line of envContent.split("\n")) {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith("#")) {
      const idx = trimmed.indexOf("=");
      if (idx !== -1) {
        const key = trimmed.slice(0, idx).trim();
        const val = trimmed.slice(idx + 1).trim().replace(/^["']|["']$/g, "");
        if (!process.env[key]) {
          process.env[key] = val;
        }
      }
    }
  }
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error("❌ Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function seed() {
  console.log("🌱 Starting Supabase Stores Seed...");

  // 1. Portal Content
  const portalPath = path.join(process.cwd(), "src", "data", "portal-content.json");
  if (fs.existsSync(portalPath)) {
    try {
      const data = JSON.parse(fs.readFileSync(portalPath, "utf-8"));
      const { error } = await supabase.from("portal_content").upsert({
        id: "active",
        data,
        updated_at: new Date().toISOString(),
      });
      if (error) {
        console.warn("⚠️  portal_content table might not exist yet:", error.message);
      } else {
        console.log("✅ portal_content seeded successfully!");
      }
    } catch (e) {
      console.error("Error reading portal-content.json:", e);
    }
  }

  // 2. Tournaments Store
  const tournamentsPath = path.join(process.cwd(), "src", "data", "tournaments-store.json");
  if (fs.existsSync(tournamentsPath)) {
    try {
      const data = JSON.parse(fs.readFileSync(tournamentsPath, "utf-8"));
      const { error } = await supabase.from("tournaments_store").upsert({
        id: "all",
        data,
        updated_at: new Date().toISOString(),
      });
      if (error) {
        console.warn("⚠️  tournaments_store table might not exist yet:", error.message);
      } else {
        console.log("✅ tournaments_store seeded successfully!");
      }
    } catch (e) {
      console.error("Error reading tournaments-store.json:", e);
    }
  }

  // 3. Schedule Store
  const schedulePath = path.join(process.cwd(), "src", "data", "schedule-store.json");
  if (fs.existsSync(schedulePath)) {
    try {
      const data = JSON.parse(fs.readFileSync(schedulePath, "utf-8"));
      const matches = Array.isArray(data) ? data : data.matches || [];
      const generatedFor = data.generatedFor || null;
      const { error } = await supabase.from("schedule_store").upsert({
        id: "active",
        data: { matches, generatedFor },
        fingerprint: generatedFor,
        updated_at: new Date().toISOString(),
      });
      if (error) {
        console.warn("⚠️  schedule_store table might not exist yet:", error.message);
      } else {
        console.log("✅ schedule_store seeded successfully!");
      }
    } catch (e) {
      console.error("Error reading schedule-store.json:", e);
    }
  }

  // 4. Live Matches Store
  const matchesPath = path.join(process.cwd(), "src", "data", "live-matches-state.json");
  if (fs.existsSync(matchesPath)) {
    try {
      const data = JSON.parse(fs.readFileSync(matchesPath, "utf-8"));
      const { error } = await supabase.from("matches_store").upsert({
        id: "active",
        data,
        updated_at: new Date().toISOString(),
      });
      if (error) {
        console.warn("⚠️  matches_store table might not exist yet:", error.message);
      } else {
        console.log("✅ matches_store seeded successfully!");
      }
    } catch (e) {
      console.error("Error reading live-matches-state.json:", e);
    }
  }

  // 5. Additional portal_content JSON stores (class_pool, class_reps, heads, umpires, squads_overrides)
  const portalStoreFiles: Array<{ id: string; file: string }> = [
    { id: "class_pool", file: "class-pool-store.json" },
    { id: "class_reps", file: "class-reps-store.json" },
    { id: "heads", file: "heads-store.json" },
    { id: "umpires", file: "umpires-store.json" },
    { id: "squads_overrides", file: "squads-override.json" },
  ];
  for (const entry of portalStoreFiles) {
    const filePath = path.join(process.cwd(), "src", "data", entry.file);
    if (!fs.existsSync(filePath)) continue;
    try {
      const data = JSON.parse(fs.readFileSync(filePath, "utf-8"));
      const { error } = await supabase.from("portal_content").upsert({
        id: entry.id,
        data,
        updated_at: new Date().toISOString(),
      });
      if (error) {
        console.warn(`⚠️  Could not seed ${entry.id}:`, error.message);
      } else {
        console.log(`✅ ${entry.id} seeded successfully!`);
      }
    } catch (e) {
      console.error(`Error reading ${entry.file}:`, e);
    }
  }

  // 6. Ensure public media storage bucket exists
  const bucket = process.env.SUPABASE_STORAGE_BUCKET || "sports-society-media";
  const { data: existingBuckets } = await supabase.storage.listBuckets();
  if (!existingBuckets?.some((b) => b.id === bucket)) {
    const { error: bucketError } = await supabase.storage.createBucket(bucket, {
      public: true,
      fileSizeLimit: 50 * 1024 * 1024,
    });
    if (bucketError) {
      console.warn(`⚠️  Could not create bucket ${bucket}:`, bucketError.message);
    } else {
      console.log(`✅ Storage bucket ${bucket} created!`);
    }
  } else {
    console.log(`✅ Storage bucket ${bucket} already exists.`);
  }

  console.log("🎉 Seeding finished!");
}

seed();
