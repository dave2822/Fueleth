/**
 * FuelETH — Duplicate Station Cleaner
 *
 * Groups stations within 80m of each other, keeps the best one,
 * deletes the rest.
 *
 * "Best" = scored by data quality:
 *   - Real Google place_id (not prefixed)  +10
 *   - Has a specific address               +3
 *   - Area is not generic "Addis Ababa"    +2
 *   - Name is not generic "Fuel Station"   +2
 *
 * Run: node scripts/clean-duplicates.js
 */

require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const { createClient } = require("@supabase/supabase-js");

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

function haversine(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function score(s) {
  let pts = 0;
  // Real Google place_id = long alphanumeric, not prefixed with source_
  if (s.place_id && !s.place_id.match(/^(osm_|here_|foursquare_|manual_)/)) pts += 10;
  if (s.address && s.address.trim())                                          pts += 3;
  if (s.area && s.area !== "Addis Ababa")                                    pts += 2;
  if (s.name && s.name !== "Fuel Station" && s.name !== "Gas Station")       pts += 2;
  return pts;
}

async function run() {
  console.log("⛽  FuelETH Duplicate Cleaner");
  console.log("═".repeat(50));

  const { data: stations, error } = await supabase
    .from("stations")
    .select("id, name, area, address, latitude, longitude, place_id, active")
    .not("latitude", "is", null);

  if (error) { console.error("❌ Load error:", error.message); return; }
  console.log(`Loaded ${stations.length} stations\n`);

  // ── Cluster stations within 80m ──────────────────────────────────────────
  const THRESHOLD_KM = 0.08;
  const visited      = new Set();
  const clusters     = [];

  for (const s of stations) {
    if (visited.has(s.id)) continue;
    const cluster = [s];
    visited.add(s.id);

    for (const t of stations) {
      if (visited.has(t.id)) continue;
      if (haversine(s.latitude, s.longitude, t.latitude, t.longitude) < THRESHOLD_KM) {
        cluster.push(t);
        visited.add(t.id);
      }
    }

    if (cluster.length > 1) clusters.push(cluster);
  }

  console.log(`Found ${clusters.length} duplicate groups:\n`);

  const toDelete = [];

  for (const cluster of clusters) {
    // Sort by score descending — highest quality wins
    cluster.sort((a, b) => score(b) - score(a));
    const keep   = cluster[0];
    const remove = cluster.slice(1);

    console.log(`  KEEP  [score:${score(keep)}]   ${keep.name} — ${keep.area}`);
    remove.forEach((r) =>
      console.log(`  DELETE[score:${score(r)}]   ${r.name} — ${r.area}`)
    );
    console.log();

    toDelete.push(...remove.map((r) => r.id));
  }

  if (!toDelete.length) {
    console.log("✅ No duplicates found — database is clean.");
    return;
  }

  console.log(`\nDeleting ${toDelete.length} duplicate stations...`);

  // Delete in batches of 100
  for (let i = 0; i < toDelete.length; i += 100) {
    const batch = toDelete.slice(i, i + 100);
    const { error: delErr } = await supabase
      .from("stations")
      .delete()
      .in("id", batch);
    if (delErr) console.error(`  ❌ Batch error: ${delErr.message}`);
    else        console.log(`  ✅ Deleted batch of ${batch.length}`);
  }

  console.log(`\n✅ Done — ${toDelete.length} duplicates removed.`);
  console.log(`Remaining stations: ${stations.length - toDelete.length}`);
}

run().catch((err) => { console.error("Fatal:", err); process.exit(1); });
