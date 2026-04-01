/**
 * Debug consent & user storage
 * Run: node scripts/debug-consent.js
 */
require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const { createClient } = require("@supabase/supabase-js");

const anon    = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);
const service = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

async function run() {
  console.log("═══════════════════════════════════════════");
  console.log("  FuelETH — Consent Debug");
  console.log("═══════════════════════════════════════════\n");

  const TEST_ID = 999999999; // fake telegram id for testing

  // 1. Check what columns exist on users table
  console.log("1. Checking users table columns...");
  const { data: cols, error: colErr } = await service
    .from("users").select("*").limit(1);
  if (colErr) {
    console.log("   ❌ Cannot read users table:", colErr.message);
  } else {
    const row = cols?.[0] || {};
    const keys = Object.keys(row);
    const needed = ["consent_given_at", "first_name", "username", "first_seen_at"];
    needed.forEach(col => {
      const has = keys.includes(col);
      console.log(`   ${has ? "✅" : "❌ MISSING"} column: ${col}`);
    });
    if (!keys.length) console.log("   ⚠️  Table is empty — no columns to inspect from rows");
  }

  // 2. Test ANON key SELECT on users
  console.log("\n2. SELECT users with ANON key...");
  const { data: selData, error: selErr } = await anon
    .from("users").select("telegram_id, consent_given_at").limit(1);
  if (selErr) console.log("   ❌ SELECT blocked:", selErr.message);
  else        console.log("   ✅ SELECT works, rows visible:", selData?.length ?? 0);

  // 3. Test ANON key UPSERT (minimal — no new columns)
  console.log("\n3. UPSERT users (minimal) with ANON key...");
  const { error: upErr1 } = await anon.from("users").upsert({
    telegram_id: TEST_ID,
    lang:        "en",
    updated_at:  new Date().toISOString(),
  }, { onConflict: "telegram_id" });
  if (upErr1) console.log("   ❌ UPSERT blocked:", upErr1.message);
  else        console.log("   ✅ UPSERT works");

  // 4. Test ANON key UPSERT with consent columns
  console.log("\n4. UPSERT users (with consent columns) with ANON key...");
  const now = new Date().toISOString();
  const { error: upErr2 } = await anon.from("users").upsert({
    telegram_id:      TEST_ID,
    lang:             "en",
    first_name:       "Test",
    username:         "testuser",
    consent_given_at: now,
    first_seen_at:    now,
    updated_at:       now,
  }, { onConflict: "telegram_id" });
  if (upErr2) console.log("   ❌ UPSERT with consent columns blocked:", upErr2.message);
  else        console.log("   ✅ UPSERT with consent columns works");

  // 5. Verify the row was actually saved
  console.log("\n5. Verify consent row saved...");
  const { data: verify, error: verErr } = await anon
    .from("users")
    .select("telegram_id, consent_given_at, first_name, lang")
    .eq("telegram_id", TEST_ID)
    .maybeSingle();
  if (verErr)   console.log("   ❌ Read back failed:", verErr.message);
  else if (!verify) console.log("   ❌ Row not found — upsert did not persist");
  else          console.log("   ✅ Row saved:", JSON.stringify(verify));

  // 6. Cleanup test row
  await service.from("users").delete().eq("telegram_id", TEST_ID);
  console.log("\n6. Test row cleaned up");

  console.log("\n═══════════════════════════════════════════");
  console.log("  Fix any ❌ above, then restart the bot.");
  console.log("═══════════════════════════════════════════\n");
}

run().catch(err => { console.error("Fatal:", err); process.exit(1); });
