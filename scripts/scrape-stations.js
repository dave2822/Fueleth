/**
 * FuelETH Multi-Source Station Scraper
 * Sources: OpenStreetMap (Overpass) + HERE Maps + Foursquare
 *
 * All sources are free — add whichever API keys you have.
 * The script will skip sources with no key and use what's available.
 *
 * Run: node scripts/scrape-stations.js
 *
 * .env keys used:
 *   SUPABASE_URL, SUPABASE_SERVICE_KEY (required)
 *   HERE_API_KEY       (optional — developer.here.com, free 250k/mo)
 *   FOURSQUARE_API_KEY (optional — developer.foursquare.com, free 1k/day)
 */

require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const { createClient } = require("@supabase/supabase-js");

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

// ─── Addis Ababa coverage ─────────────────────────────────────────────────────
const CENTER     = { lat: 9.0192, lng: 38.7525 };
const RADIUS_M   = 22000; // 22km covers all of Addis
const OSM_BBOX   = "8.82,38.60,9.18,38.92"; // south,west,north,east

// Deduplication threshold — stations within this distance (km) = same place
const DEDUP_KM = 0.08; // 80 metres

// ─── Math ─────────────────────────────────────────────────────────────────────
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

// ─── Known sub-cities for area detection ─────────────────────────────────────
const SUB_CITIES = [
  "Bole","Kirkos","Arada","Lideta","Yeka","Nifas Silk","Kolfe",
  "Gulele","Akaky","Lemi Kura","Addis Ketema","Kality","Megenagna",
  "CMC","Sarbet","Piassa","Mexico","Gerji","Ayat","Summit","Gofa",
  "Saris","Lebu","Kazanchis","Urael","Lamberet","Goro","Tor Hailoch",
  "Shiromeda","Entoto","Ferensay","Lafto","Jemo","Kore","Nifas Silk-Lafto",
];

function detectArea(text = "") {
  const lower = text.toLowerCase();
  for (const sc of SUB_CITIES) {
    if (lower.includes(sc.toLowerCase())) return sc;
  }
  return "Addis Ababa";
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

// ─── Source 1: OpenStreetMap (Overpass) ──────────────────────────────────────
async function fromOverpass() {
  console.log("\n📡 Source 1: OpenStreetMap (Overpass)");

  const query = `
    [out:json][timeout:60];
    (
      node["amenity"="fuel"](${OSM_BBOX});
      way["amenity"="fuel"](${OSM_BBOX});
      relation["amenity"="fuel"](${OSM_BBOX});
    );
    out center body;
  `;

  const mirrors = [
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass-api.de/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  ];

  let body;
  for (const mirror of mirrors) {
    try {
      process.stdout.write(`   Trying ${mirror}... `);
      const res = await fetch(mirror, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: `data=${encodeURIComponent(query)}`,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      body = await res.json();
      console.log("✅");
      break;
    } catch (e) { console.log(`❌ ${e.message}`); }
  }

  if (!body?.elements?.length) { console.log("   No data returned"); return []; }

  const results = [];
  for (const el of body.elements) {
    const lat  = el.lat  ?? el.center?.lat;
    const lng  = el.lon  ?? el.center?.lon;
    if (!lat || !lng) continue;
    const tags = el.tags || {};
    const addr = [tags["addr:street"], tags["addr:housenumber"]].filter(Boolean).join(" ");
    results.push({
      name:      tags.name || tags["name:en"] || tags.brand || tags.operator || "Fuel Station",
      area:      detectArea([tags["addr:suburb"], tags.neighbourhood, tags.district, tags.name].join(" ")),
      address:   addr || null,
      latitude:  lat,
      longitude: lng,
      source:    "osm",
    });
  }
  console.log(`   → ${results.length} stations`);
  return results;
}

// ─── Source 2: HERE Maps ──────────────────────────────────────────────────────
async function fromHERE() {
  const key = process.env.HERE_API_KEY;
  if (!key) { console.log("\n⏭️  Source 2: HERE Maps — skipped (no HERE_API_KEY in .env)"); return []; }

  console.log("\n📡 Source 2: HERE Maps");

  const seen    = new Set();
  const results = [];

  function addItem(item) {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    const lat = item.position?.lat;
    const lng = item.position?.lng;
    if (!lat || !lng) return false;
    const addr = item.address;
    results.push({
      name:      item.title,
      area:      detectArea([addr?.district, addr?.subdistrict, addr?.label, item.title].join(" ")),
      address:   addr?.label || null,
      latitude:  lat,
      longitude: lng,
      source:    "here",
    });
    return true;
  }

  // ── Part A: Browse by category 700-7600-0116 (Petrol/Gas Station) ───────────
  // This is the most reliable way — returns all stations regardless of name.
  console.log("   Part A: category browse (petrol/gas stations)...");
  try {
    for (let offset = 0; offset < 600; offset += 100) {
      const url =
        `https://browse.search.hereapi.com/v1/browse` +
        `?at=${CENTER.lat},${CENTER.lng}` +
        `&categories=700-7600-0116` +
        `&in=circle:${CENTER.lat},${CENTER.lng};r=${RADIUS_M}` +
        `&limit=100` +
        `&offset=${offset}` +
        `&apiKey=${key}`;

      const res  = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const items = data.items || [];
      if (!items.length) break;

      let added = 0;
      for (const item of items) { if (addItem(item)) added++; }
      console.log(`   offset ${offset}: ${items.length} items, ${added} new`);
      if (items.length < 100) break;
      await sleep(200);
    }
  } catch (e) { console.log(`   Browse ❌ ${e.message}`); }

  // ── Part B: Keyword search for Ethiopian fuel brands not in the category ─────
  const BRAND_QUERIES = [
    "NOC Ethiopia fuel",
    "Total service station Addis",
    "Oilibya Ethiopia Addis",
    "Nile Petroleum Addis Ababa",
    "Kobil Ethiopia Addis",
    "Bekele Walelegn fuel",
  ];

  console.log("   Part B: brand keyword search...");
  for (const q of BRAND_QUERIES) {
    process.stdout.write(`   "${q}"... `);
    try {
      const url =
        `https://discover.search.hereapi.com/v1/discover` +
        `?at=${CENTER.lat},${CENTER.lng}` +
        `&q=${encodeURIComponent(q)}` +
        `&in=circle:${CENTER.lat},${CENTER.lng};r=${RADIUS_M}` +
        `&limit=100` +
        `&apiKey=${key}`;

      const res  = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const items = data.items || [];
      let added = 0;

      for (const item of items) {
        // Only keep items that look like fuel stations
        const cats = (item.categories || []).map((c) => c.id);
        const isFuel =
          cats.some((c) => c.startsWith("700-7600") || c.startsWith("700-7400")) ||
          Boolean(item.title?.toLowerCase().match(/fuel|petrol|gas|noc|total|oil|kobil|nile|petroleum/));
        if (!isFuel) continue;
        if (addItem(item)) added++;
      }
      console.log(`${items.length} results, ${added} new fuel`);
    } catch (e) { console.log(`❌ ${e.message}`); }
    await sleep(300);
  }

  console.log(`   → ${results.length} stations`);
  return results;
}

// ─── Source 3: Foursquare ─────────────────────────────────────────────────────
async function fromFoursquare() {
  const key = process.env.FOURSQUARE_API_KEY;
  if (!key) { console.log("\n⏭️  Source 3: Foursquare — skipped (no FOURSQUARE_API_KEY in .env)"); return []; }

  console.log("\n📡 Source 3: Foursquare");

  // Foursquare category 19014 = Gas Station / Fuel Station
  const SEARCHES = ["gas station", "fuel station", "petrol station", "NOC", "Total", "Oilibya"];
  const seen     = new Set();
  const results  = [];

  // Validate key with a single probe request before looping
  {
    const probe = await fetch(
      `https://api.foursquare.com/v3/places/search?query=test&ll=${CENTER.lat},${CENTER.lng}&limit=1`,
      { headers: { Authorization: key, Accept: "application/json" } }
    ).catch(() => null);
    if (!probe || probe.status === 401) {
      console.log("   ⚠️  Foursquare key returned 401 — key may be expired or invalid.");
      console.log("   Get a new free key at developer.foursquare.com → My Apps → Create App");
      return [];
    }
  }

  for (const q of SEARCHES) {
    process.stdout.write(`   "${q}"... `);
    try {
      const url =
        `https://api.foursquare.com/v3/places/search` +
        `?query=${encodeURIComponent(q)}` +
        `&ll=${CENTER.lat},${CENTER.lng}` +
        `&radius=${RADIUS_M}` +
        `&categories=19014` +
        `&limit=50` +
        `&fields=fsq_id,name,location,categories`;

      const res = await fetch(url, {
        headers: { Authorization: key, Accept: "application/json" },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const items = data.results || [];
      let added = 0;

      for (const item of items) {
        if (seen.has(item.fsq_id)) continue;
        seen.add(item.fsq_id);
        const lat = item.location?.lat;
        const lng = item.location?.lng;
        if (!lat || !lng) continue;
        added++;

        const loc = item.location;
        results.push({
          name:      item.name,
          area:      detectArea([loc?.neighborhood, loc?.locality, loc?.address, item.name].join(" ")),
          address:   loc?.formatted_address || loc?.address || null,
          latitude:  lat,
          longitude: lng,
          source:    "foursquare",
        });
      }
      console.log(`${items.length} results, ${added} new`);
    } catch (e) { console.log(`❌ ${e.message}`); }

    await sleep(500); // stay under rate limit
  }
  console.log(`   → ${results.length} stations`);
  return results;
}

// ─── Source 4a: Google Places — Grid Nearby Search (comprehensive) ───────────
// Divides Addis Ababa into a grid and runs a Nearby Search at each point
// using type=gas_station. This catches stations that keyword searches miss.
async function fromGoogleGrid() {
  const key = process.env.GOOGLE_MAPS_KEY;
  if (!key) { console.log("\n⏭️  Source 4a: Google Nearby Grid — skipped (no GOOGLE_MAPS_KEY in .env)"); return []; }

  console.log("\n📡 Source 4a: Google Places Nearby Search (systematic grid)");

  // Grid covering Addis Ababa proper — ~0.025° ≈ 2.8 km spacing
  const LAT_MIN = 8.87, LAT_MAX = 9.16, LAT_STEP = 0.025;
  const LNG_MIN = 38.64, LNG_MAX = 38.89, LNG_STEP = 0.027;
  const SEARCH_RADIUS = 2500; // metres — overlaps with adjacent grid cells

  const gridPoints = [];
  for (let lat = LAT_MIN; lat <= LAT_MAX + 1e-9; lat += LAT_STEP) {
    for (let lng = LNG_MIN; lng <= LNG_MAX + 1e-9; lng += LNG_STEP) {
      gridPoints.push({ lat: parseFloat(lat.toFixed(5)), lng: parseFloat(lng.toFixed(5)) });
    }
  }
  console.log(`   Grid: ${gridPoints.length} points, ${SEARCH_RADIUS}m radius each`);

  const seen    = new Set();
  const results = [];

  for (let i = 0; i < gridPoints.length; i++) {
    const { lat, lng } = gridPoints[i];
    process.stdout.write(`   [${i + 1}/${gridPoints.length}] (${lat.toFixed(3)},${lng.toFixed(3)})... `);

    try {
      let url =
        `https://maps.googleapis.com/maps/api/place/nearbysearch/json` +
        `?location=${lat},${lng}` +
        `&radius=${SEARCH_RADIUS}` +
        `&type=gas_station` +
        `&key=${key}`;

      let pageCount = 0;
      let pointAdded = 0;

      while (url && pageCount < 3) {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();

        if (data.status === "REQUEST_DENIED") {
          console.log(`❌ API key rejected: ${data.error_message}`);
          return results;
        }

        for (const place of data.results || []) {
          if (seen.has(place.place_id)) continue;
          seen.add(place.place_id);

          const plat = place.geometry?.location?.lat;
          const plng = place.geometry?.location?.lng;
          if (!plat || !plng) continue;

          pointAdded++;
          results.push({
            name:      place.name,
            area:      detectArea(place.vicinity || place.name),
            address:   place.vicinity || null,
            latitude:  plat,
            longitude: plng,
            source:    "google",
            place_id:  place.place_id,
          });
        }

        if (data.next_page_token) {
          await sleep(2200); // Google requires a delay before next_page_token is valid
          url =
            `https://maps.googleapis.com/maps/api/place/nearbysearch/json` +
            `?pagetoken=${data.next_page_token}` +
            `&key=${key}`;
          pageCount++;
        } else {
          url = null;
        }
      }
      console.log(`${pointAdded} new`);
    } catch (e) { console.log(`❌ ${e.message}`); }

    await sleep(150); // stay under quota
  }

  console.log(`   → ${results.length} unique stations from grid`);
  return results;
}

// ─── Source 4b: Google Places — Ethiopian brand text search (supplement) ──────
// Catches named stations that may not surface in the Nearby Search type filter
async function fromGoogleBrands() {
  const key = process.env.GOOGLE_MAPS_KEY;
  if (!key) return [];

  console.log("\n📡 Source 4b: Google Places Text Search (Ethiopian fuel brands)");

  const SEARCHES = [
    "NOC fuel station Addis Ababa",
    "Total Ethiopia Addis Ababa",
    "Oilibya Addis Ababa",
    "Nile Petroleum Addis Ababa",
    "Kobil Addis Ababa",
    "Bekele Walelegn fuel Addis",
    "Libya Oil Ethiopia Addis",
    "ነዳጅ ጣቢያ አዲስ አበባ",
  ];

  const seen    = new Set();
  const results = [];

  for (const q of SEARCHES) {
    process.stdout.write(`   "${q}"... `);
    try {
      let url =
        `https://maps.googleapis.com/maps/api/place/textsearch/json` +
        `?query=${encodeURIComponent(q)}` +
        `&location=${CENTER.lat},${CENTER.lng}` +
        `&radius=${RADIUS_M}` +
        `&key=${key}`;

      let pageCount = 0;
      let added = 0;

      while (url && pageCount < 3) {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();

        if (data.status === "REQUEST_DENIED") {
          console.log(`❌ ${data.error_message}`);
          return results;
        }

        for (const place of data.results || []) {
          if (seen.has(place.place_id)) continue;
          seen.add(place.place_id);

          const lat = place.geometry?.location?.lat;
          const lng = place.geometry?.location?.lng;
          if (!lat || !lng) continue;

          added++;
          results.push({
            name:      place.name,
            area:      detectArea(place.formatted_address || place.name),
            address:   place.formatted_address || null,
            latitude:  lat,
            longitude: lng,
            source:    "google",
            place_id:  place.place_id,
          });
        }

        if (data.next_page_token) {
          await sleep(2200);
          url =
            `https://maps.googleapis.com/maps/api/place/textsearch/json` +
            `?pagetoken=${data.next_page_token}` +
            `&key=${key}`;
          pageCount++;
        } else {
          url = null;
        }
      }
      console.log(`${added} new`);
    } catch (e) { console.log(`❌ ${e.message}`); }

    await sleep(500);
  }

  console.log(`   → ${results.length} additional stations from brand searches`);
  return results;
}

// ─── Deduplicate by proximity ─────────────────────────────────────────────────
function deduplicate(stations) {
  const kept = [];
  for (const s of stations) {
    const isDupe = kept.some(
      (k) => haversine(k.latitude, k.longitude, s.latitude, s.longitude) < DEDUP_KM
    );
    if (!isDupe) kept.push(s);
  }
  return kept;
}

// ─── Main ─────────────────────────────────────────────────────────────────────
async function run() {
  console.log("⛽  FuelETH Multi-Source Station Scraper");
  console.log("═".repeat(50));

  // Google grid runs first (sequential) so its seen-set deduplicates brands pass
  const googleGrid   = await fromGoogleGrid();
  const googleBrands = await fromGoogleBrands();

  // Merge Google results, deduplicating by place_id
  const googleSeen = new Set(googleGrid.map((s) => s.place_id));
  const googleNew  = googleBrands.filter((s) => !googleSeen.has(s.place_id));
  const google     = [...googleGrid, ...googleNew];

  // Fetch remaining sources in parallel
  const [osm, here, fsq] = await Promise.all([
    fromOverpass(),
    fromHERE(),
    fromFoursquare(),
  ]);

  const all = [...osm, ...here, ...fsq, ...google];
  console.log(`\n─── Combining sources ──────────────────────────────`);
  console.log(`OSM: ${osm.length}  HERE: ${here.length}  Foursquare: ${fsq.length}  Google: ${google.length} (grid: ${googleGrid.length} + brands: ${googleNew.length})`);
  console.log(`Total before dedup: ${all.length}`);

  const deduped = deduplicate(all);
  console.log(`Total after cross-source dedup (${DEDUP_KM * 1000}m): ${deduped.length}`);

  // ── Load existing DB stations to avoid overwriting verified/manual entries ──
  console.log(`\n📥 Loading existing stations from DB...`);
  const { data: existing, error: loadErr } = await supabase
    .from("stations")
    .select("latitude, longitude, place_id");
  if (loadErr) { console.error("❌ Could not load existing stations:", loadErr.message); return; }
  console.log(`   ${existing.length} stations already in DB`);

  // Skip any scraped station within 80m of an existing DB record
  const unique = deduped.filter((s) =>
    !existing.some((e) => haversine(e.latitude, e.longitude, s.latitude, s.longitude) < DEDUP_KM)
  );
  console.log(`   ${deduped.length - unique.length} skipped (already covered by existing stations)`);
  console.log(`   ${unique.length} genuinely new stations to insert`);

  // Preview
  console.log(`\n📋 Sample (first 8 new):`);
  unique.slice(0, 8).forEach((s) =>
    console.log(`  [${s.source.padEnd(10)}] ${s.name} — ${s.area} (${s.latitude.toFixed(4)}, ${s.longitude.toFixed(4)})`)
  );

  if (!unique.length) {
    console.log("\n✅ Nothing new to insert — database is already up to date.");
    return;
  }

  // Insert only genuinely new stations (no upsert — we deliberately never overwrite existing rows)
  console.log(`\n📤 Inserting ${unique.length} new stations into Supabase...`);
  let inserted = 0;
  let failed   = 0;

  for (let i = 0; i < unique.length; i += 50) {
    const batch = unique.slice(i, i + 50).map((s) => ({
      name:      s.name,
      area:      s.area,
      address:   s.address,
      latitude:  s.latitude,
      longitude: s.longitude,
      place_id:  s.place_id || `${s.source}_${s.latitude.toFixed(6)}_${s.longitude.toFixed(6)}`,
      active:    true,
      verified:  false,
    }));

    // ignoreDuplicates:true = skip on place_id conflict, never overwrite
    const { error } = await supabase
      .from("stations")
      .upsert(batch, { onConflict: "place_id", ignoreDuplicates: true });

    if (error) {
      console.error(`  ❌ Batch ${Math.floor(i / 50) + 1}: ${error.message}`);
      failed += batch.length;
    } else {
      inserted += batch.length;
      console.log(`  ✅ Batch ${Math.floor(i / 50) + 1}: ${batch.length} stations`);
    }
  }

  console.log("\n" + "═".repeat(50));
  console.log(`✅ Done — ${inserted} inserted/updated, ${failed} failed`);
  console.log(`\nSources used: OSM${process.env.HERE_API_KEY ? " + HERE" : ""}${process.env.FOURSQUARE_API_KEY ? " + Foursquare" : ""}${process.env.GOOGLE_MAPS_KEY ? " + Google (grid + brands)" : ""}`);
  console.log(`\nNext: open the Admin Dashboard → Stations to review names and mark verified stations.`);
}

run().catch((err) => { console.error("Fatal:", err); process.exit(1); });
