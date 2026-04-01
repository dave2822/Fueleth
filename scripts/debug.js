require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const { createClient } = require("@supabase/supabase-js");

const anonClient    = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);
const serviceClient = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

async function run() {
  console.log("═══════════════════════════════════════════════════");
  console.log("  FuelETH — Full Debug");
  console.log("═══════════════════════════════════════════════════\n");

  // ── 1. Get a real station ID to test with ──────────────────────────────
  console.log("1. Fetching a station with ANON key...");
  const { data: stations, error: e1 } = await anonClient
    .from("stations").select("id, name").eq("active", true).limit(1);
  if (e1)              { console.log("   ❌ Error:", e1.message); }
  else if (!stations?.length) { console.log("   ❌ No stations returned (RLS blocking SELECT?)"); }
  else                { console.log(`   ✅ Got station: ${stations[0].name} (${stations[0].id})`); }

  const stationId = stations?.[0]?.id;
  if (!stationId) { console.log("\nCannot continue without a station ID."); return; }

  // ── 2. Insert a community report (anon = what the bot does) ────────────
  console.log("\n2. Inserting community report with ANON key...");
  const { data: rep, error: e2 } = await anonClient
    .from("community_reports")
    .insert({
      station_id:      stationId,
      user_telegram_id: 99999,
      fuel_type:       "petrol",
      status:          "available",
      queue_level:     "short",
      note:            "debug test",
      source:          "debug",
    })
    .select()
    .single();
  if (e2) { console.log("   ❌ Insert error:", e2.message); }
  else    { console.log("   ✅ Inserted report ID:", rep?.id); }

  // ── 3. Read community reports (anon) ───────────────────────────────────
  console.log("\n3. Reading community_reports with ANON key...");
  const { data: reps, error: e3 } = await anonClient
    .from("community_reports").select("id, status, fuel_type").limit(3);
  if (e3)             { console.log("   ❌ Error:", e3.message); }
  else if (!reps?.length) { console.log("   ❌ No rows returned (missing SELECT policy?)"); }
  else                { console.log(`   ✅ ${reps.length} report(s) visible`); }

  // ── 4. Read community reports with station join ─────────────────────────
  console.log("\n4. Reading community_reports WITH station join (anon)...");
  const { data: joined, error: e4 } = await anonClient
    .from("community_reports")
    .select("id, status, fuel_type, stations(name, area)")
    .limit(3);
  if (e4)   { console.log("   ❌ Error:", e4.message); }
  else      {
    const hasJoin = joined?.some(r => r.stations !== null);
    console.log(`   ${hasJoin ? "✅" : "⚠️ "} ${joined?.length} rows — station join: ${hasJoin ? "working" : "null (FK missing?)"}`);
    if (joined?.[0]) console.log("   Sample:", JSON.stringify(joined[0]));
  }

  // ── 5. Upsert fuel_status (anon) ───────────────────────────────────────
  console.log("\n5. Upserting fuel_status with ANON key...");
  const { error: e5 } = await anonClient
    .from("fuel_status")
    .upsert({
      station_id:            stationId,
      fuel_type:             "petrol",
      status:                "available",
      queue_level:           "short",
      last_community_update: new Date().toISOString(),
    }, { onConflict: "station_id,fuel_type" });
  if (e5) { console.log("   ❌ Error:", e5.message); }
  else    { console.log("   ✅ fuel_status upsert succeeded"); }

  // ── 6. Read fuel_status ────────────────────────────────────────────────
  console.log("\n6. Reading fuel_status with ANON key...");
  const { data: fs, error: e6 } = await anonClient
    .from("fuel_status").select("*").eq("station_id", stationId);
  if (e6)           { console.log("   ❌ Error:", e6.message); }
  else if (!fs?.length) { console.log("   ❌ Empty — upsert didn't persist or SELECT blocked"); }
  else              { console.log(`   ✅ ${fs.length} fuel_status row(s) for this station`); }

  // ── 7. Delete test report (cleanup) ────────────────────────────────────
  if (rep?.id) {
    console.log("\n7. Delete test report with ANON key...");
    const { error: e7 } = await anonClient
      .from("community_reports").delete().eq("id", rep.id);
    if (e7) { console.log("   ❌ Delete error:", e7.message, "(admin panel Delete button will fail)"); }
    else    { console.log("   ✅ Delete works"); }
  }

  console.log("\n═══════════════════════════════════════════════════");
  console.log("  Done. Fix any ❌ above before testing the bot.");
  console.log("═══════════════════════════════════════════════════\n");
}

run();
