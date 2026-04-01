/**
 * FuelETH — Area Fixer (Reverse Geocoding)
 *
 * Fixes stations where area = "Addis Ababa" (generic/wrong) by calling
 * Google Reverse Geocoding to get the real sub-city name.
 *
 * Google returns address components like:
 *   sublocality_level_1  → "Bole", "Kirkos", "Yeka", etc.
 *   administrative_area_level_3 → also sometimes has sub-city
 *
 * We normalize the result against our known sub-city list.
 *
 * Cost: ~$0.005 per 1,000 requests (very cheap).
 * Free tier: $200/month credit = 40,000 free requests.
 *
 * Run: node scripts/fix-areas.js
 * Add --all flag to update ALL stations, not just generic ones:
 *   node scripts/fix-areas.js --all
 *
 * .env keys: SUPABASE_URL, SUPABASE_SERVICE_KEY, GOOGLE_MAPS_KEY
 */

require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const { createClient } = require("@supabase/supabase-js");

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

const GOOGLE_KEY = process.env.GOOGLE_MAPS_KEY;

// ── Known Addis Ababa sub-cities ─────────────────────────────────────────────
// Keys = lowercase variants that Google may return, value = canonical name
const SUBCITY_MAP = {
  "bole":               "Bole",
  "kirkos":             "Kirkos",
  "arada":              "Arada",
  "lideta":             "Lideta",
  "yeka":               "Yeka",
  "nifas silk":        "Nifas Silk-Lafto",
  "nifas silk-lafto":  "Nifas Silk-Lafto",
  "nifas silk lafto":  "Nifas Silk-Lafto",
  "kolfe":              "Kolfe Keranio",
  "kolfe keranio":      "Kolfe Keranio",
  "gulele":             "Gulele",
  "akaky":              "Akaky Kaliti",
  "akaky kaliti":       "Akaky Kaliti",
  "lemi kura":          "Lemi Kura",
  "addis ketema":       "Addis Ketema",
  "kality":             "Akaky Kaliti",
  // Common landmarks / neighbourhoods → sub-city
  "megenagna":          "Yeka",
  "cmc":                "Yeka",
  "ayat":               "Yeka",
  "summit":             "Bole",
  "gerji":              "Bole",
  "kazanchis":          "Kirkos",
  "urael":              "Bole",
  "piassa":             "Arada",
  "mexico":             "Lideta",
  "sarbet":             "Nifas Silk-Lafto",
  "lebu":               "Nifas Silk-Lafto",
  "jemo":               "Nifas Silk-Lafto",
  "gofa":               "Nifas Silk-Lafto",
  "lamberet":           "Yeka",
  "lafto":              "Nifas Silk-Lafto",
  "saris":              "Akaky Kaliti",
  "kore":               "Akaky Kaliti",
  "tor hailoch":        "Nifas Silk-Lafto",
  "shiromeda":          "Gulele",
  "entoto":             "Gulele",
  "ferensay":           "Kolfe Keranio",
  "goro":               "Yeka",
};

function normalizeArea(googleText) {
  if (!googleText) return null;
  const lower = googleText.toLowerCase().trim();

  // Direct match or substring match in SUBCITY_MAP
  for (const [key, canonical] of Object.entries(SUBCITY_MAP)) {
    if (lower === key || lower.includes(key)) return canonical;
  }
  return null;
}

async function reverseGeocode(lat, lng) {
  const url =
    `https://maps.googleapis.com/maps/api/geocode/json` +
    `?latlng=${lat},${lng}` +
    `&result_type=sublocality|administrative_area_level_3|neighborhood` +
    `&key=${GOOGLE_KEY}`;

  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();

  if (data.status === "REQUEST_DENIED") throw new Error(data.error_message);
  if (data.status === "ZERO_RESULTS" || !data.results?.length) return null;

  // Walk all results and all address_components looking for a match
  for (const result of data.results) {
    for (const comp of result.address_components || []) {
      const area = normalizeArea(comp.long_name) || normalizeArea(comp.short_name);
      if (area) return area;
    }
  }

  // Fallback: try parsing the formatted_address of the first result
  return normalizeArea(data.results[0]?.formatted_address) || null;
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function run() {
  if (!GOOGLE_KEY) {
    console.error("❌ GOOGLE_MAPS_KEY not set in .env");
    process.exit(1);
  }

  const updateAll = process.argv.includes("--all");

  console.log("🗺️  FuelETH Area Fixer");
  console.log("═".repeat(50));
  console.log(updateAll
    ? "Mode: all stations"
    : "Mode: generic areas only (area = 'Addis Ababa')");

  // Load stations
  let query = supabase
    .from("stations")
    .select("id, name, area, latitude, longitude")
    .not("latitude", "is", null);

  if (!updateAll) {
    query = query.eq("area", "Addis Ababa");
  }

  const { data: stations, error } = await query;
  if (error) { console.error("❌ Load error:", error.message); return; }
  console.log(`\nLoaded ${stations.length} stations to process\n`);

  let updated = 0;
  let skipped = 0;
  let failed  = 0;

  for (let i = 0; i < stations.length; i++) {
    const s = stations[i];
    process.stdout.write(`[${i + 1}/${stations.length}] ${s.name.padEnd(35)} `);

    try {
      const area = await reverseGeocode(s.latitude, s.longitude);

      if (!area) {
        console.log(`⚪ no match (kept: ${s.area})`);
        skipped++;
      } else if (area === s.area) {
        console.log(`✓ already correct: ${area}`);
        skipped++;
      } else {
        const { error: upErr } = await supabase
          .from("stations")
          .update({ area })
          .eq("id", s.id);

        if (upErr) {
          console.log(`❌ update error: ${upErr.message}`);
          failed++;
        } else {
          console.log(`✅ ${s.area} → ${area}`);
          updated++;
        }
      }
    } catch (e) {
      console.log(`❌ geocode error: ${e.message}`);
      failed++;
    }

    // ~10 req/s — well within Google's 50 req/s limit
    await sleep(110);
  }

  console.log("\n" + "═".repeat(50));
  console.log(`✅ Updated: ${updated}`);
  console.log(`⚪ Skipped: ${skipped}`);
  console.log(`❌ Failed:  ${failed}`);
  console.log(`\nDone. Refresh the admin dashboard to see updated areas.`);
}

run().catch((err) => { console.error("Fatal:", err); process.exit(1); });
