/**
 * FuelETH Station Seeder — OpenStreetMap (Overpass API)
 * Completely free, no API key needed.
 *
 * Run once:  node scripts/seed-stations.js
 *
 * Requires in .env:
 *   SUPABASE_URL=...
 *   SUPABASE_KEY=...
 */

require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const { createClient } = require("@supabase/supabase-js");

// ─── Validate env ────────────────────────────────────────────────────────────
const missing = ["SUPABASE_URL", "SUPABASE_SERVICE_KEY"].filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`❌ Missing env vars: ${missing.join(", ")}`);
  console.error("SUPABASE_SERVICE_KEY is the service_role key from Supabase → Settings → API");
  process.exit(1);
}

// Use service role key — bypasses RLS, safe for a local seed script only
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

// ─── Addis Ababa bounding box ────────────────────────────────────────────────
// south, west, north, east
const BBOX = "8.85,38.65,9.15,38.90";

// Overpass QL query — fetches all OSM nodes/ways tagged amenity=fuel
const OVERPASS_QUERY = `
[out:json][timeout:60];
(
  node["amenity"="fuel"](${BBOX});
  way["amenity"="fuel"](${BBOX});
  relation["amenity"="fuel"](${BBOX});
);
out center body;
`;

const OVERPASS_MIRRORS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
];

// ─── Known Addis sub-cities for area detection ───────────────────────────────
const SUB_CITIES = [
  "Bole", "Kirkos", "Arada", "Lideta", "Yeka", "Nifas Silk",
  "Kolfe", "Gulele", "Akaky", "Lemi Kura", "Addis Ketema",
  "Kality", "Megenagna", "CMC", "Sarbet", "Piassa", "Mexico",
  "Gerji", "Ayat", "Summit", "Gofa", "Saris", "Lebu",
];

function detectArea(tags) {
  // OSM tags that might hold neighbourhood/area info
  const candidates = [
    tags["addr:suburb"],
    tags["addr:city_district"],
    tags["addr:neighbourhood"],
    tags["addr:quarter"],
    tags.neighbourhood,
    tags.district,
  ].filter(Boolean);

  if (candidates.length) return candidates[0];

  // Try to match a known sub-city in the name or address fields
  const haystack = [tags.name, tags["addr:street"], tags.description]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  for (const sc of SUB_CITIES) {
    if (haystack.includes(sc.toLowerCase())) return sc;
  }

  return "Addis Ababa";
}

function buildName(tags) {
  return (
    tags.name ||
    tags["name:en"] ||
    tags["name:am"] ||
    tags.brand ||
    tags.operator ||
    "Fuel Station"
  );
}

// ─── Main ────────────────────────────────────────────────────────────────────

async function run() {
  console.log("⛽  FuelETH Station Seeder (OpenStreetMap / Overpass)");
  console.log("─".repeat(50));
  console.log("📡 Fetching fuel stations in Addis Ababa...\n");

  // ── Fetch from Overpass (tries each mirror until one works) ─────────────
  let body;
  for (const mirror of OVERPASS_MIRRORS) {
    try {
      process.stdout.write(`📡 Trying ${mirror} ... `);
      const res = await fetch(mirror, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: `data=${encodeURIComponent(OVERPASS_QUERY)}`,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      body = await res.json();
      console.log("✅");
      break;
    } catch (err) {
      console.log(`❌ ${err.message}`);
    }
  }

  if (!body) {
    console.error("\nAll Overpass mirrors failed. Try again in a few minutes.");
    process.exit(1);
  }

  const elements = body.elements || [];
  console.log(`✅ OSM returned ${elements.length} elements\n`);

  if (!elements.length) {
    console.log("No stations found. The bounding box or query may need adjusting.");
    return;
  }

  // ── Parse elements ───────────────────────────────────────────────────────
  const stations = [];
  const seen = new Set();

  for (const el of elements) {
    // Get lat/lng — nodes have lat/lon directly; ways/relations have a center
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    if (!lat || !lng) continue;

    const tags = el.tags || {};
    const osmId = `osm_${el.type}_${el.id}`;

    if (seen.has(osmId)) continue;
    seen.add(osmId);

    stations.push({
      name:      buildName(tags),
      address:   [tags["addr:street"], tags["addr:housenumber"]]
                   .filter(Boolean)
                   .join(" ") || null,
      area:      detectArea(tags),
      latitude:  lat,
      longitude: lng,
      place_id:  osmId,   // used as unique key to prevent duplicate inserts
      active:    true,
      verified:  false,
    });
  }

  console.log(`Parsed ${stations.length} unique stations`);

  // Show a preview
  console.log("\n📋 Sample (first 5):");
  stations.slice(0, 5).forEach((s) =>
    console.log(`  • ${s.name} — ${s.area} (${s.latitude.toFixed(4)}, ${s.longitude.toFixed(4)})`)
  );

  // ── Insert into Supabase ─────────────────────────────────────────────────
  console.log("\n📤 Inserting into Supabase...");
  let inserted = 0;
  let failed   = 0;

  for (let i = 0; i < stations.length; i += 50) {
    const batch = stations.slice(i, i + 50);
    const { error } = await supabase
      .from("stations")
      .insert(batch);

    if (error) {
      console.error(`  ❌ Batch ${Math.floor(i / 50) + 1}:`, error.message);
      failed += batch.length;
    } else {
      inserted += batch.length;
      console.log(`  ✅ Batch ${Math.floor(i / 50) + 1}: ${batch.length} stations`);
    }
  }

  console.log("\n" + "─".repeat(50));
  console.log(`✅ Done — ${inserted} inserted, ${failed} failed`);
  console.log("\nNext steps:");
  console.log("  1. Open Supabase → Table Editor → stations to review");
  console.log("  2. Use the Admin Dashboard to fix names and mark verified stations");
  console.log("  3. The bot's /nearby command now has real data to work with\n");
}

run().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
