import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, "../src/data");

const isStrict = process.argv.includes("--strict");

interface FoundItem {
  file: string;
  type: "placeholder" | "sample";
  detail: string;
}

const found: FoundItem[] = [];

function scanObject(file: string, obj: any, pathStr = "") {
  if (!obj) return;

  if (typeof obj === "string") {
    if (obj.includes("[") && obj.includes("]")) {
      found.push({ file, type: "placeholder", detail: `${pathStr}: "${obj}"` });
    }
  } else if (typeof obj === "boolean") {
    if (pathStr.endsWith("_sample") && obj === true) {
      found.push({ file, type: "sample", detail: `${pathStr}: true` });
    }
  } else if (Array.isArray(obj)) {
    obj.forEach((item, index) => scanObject(file, item, `${pathStr}[${index}]`));
  } else if (typeof obj === "object") {
    if (obj._sample === true) {
      found.push({ file, type: "sample", detail: `${pathStr}._sample: true` });
    }
    for (const [key, value] of Object.entries(obj)) {
      scanObject(file, value, pathStr ? `${pathStr}.${key}` : key);
    }
  }
}

const files = fs.readdirSync(dataDir).filter((f) => f.endsWith(".json"));

for (const file of files) {
  const content = JSON.parse(fs.readFileSync(path.join(dataDir, file), "utf8"));
  scanObject(file, content);
}

const placeholderCount = found.filter((x) => x.type === "placeholder").length;
const sampleCount = found.filter((x) => x.type === "sample").length;

console.log("=== NTU SPORTS SOCIETY CONTENT AUDIT ===");
console.log(`Files inspected: ${files.length}`);
console.log(`Placeholders found: ${placeholderCount}`);
console.log(`Sample records found: ${sampleCount}`);

if (found.length > 0) {
  console.log("\nSample of items found:");
  found.slice(0, 15).forEach((item) => {
    console.log(`  [${item.type.toUpperCase()}] ${item.file} -> ${item.detail}`);
  });
  if (found.length > 15) {
    console.log(`  ... and ${found.length - 15} more items.`);
  }
}

if (isStrict) {
  if (found.length > 0) {
    console.error(`\n[STRICT CHECK FAILED] Content check failed before launch: ${found.length} placeholder/sample items exist.`);
    process.exit(1);
  } else {
    console.log("\n[STRICT CHECK PASSED] 0 placeholder or sample records found.");
    process.exit(0);
  }
} else {
  console.log("\n[CONTENT AUDIT COMPLETE] Marked placeholders and sample data documented successfully.");
  process.exit(0);
}
