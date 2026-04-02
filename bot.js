/**
 * FuelETH Telegram Bot
 * Stack: Node.js + Telegraf v4 + Supabase
 *
 * Install deps:
 *   npm install telegraf @supabase/supabase-js dotenv node-cron
 *
 * .env required:
 *   BOT_TOKEN=your_telegram_bot_token
 *   SUPABASE_URL=https://xxxx.supabase.co
 *   SUPABASE_KEY=your_supabase_anon_key
 */

require("dotenv").config();
const { Telegraf, Markup, session } = require("telegraf");
const { createClient } = require("@supabase/supabase-js");
const cron = require("node-cron");
const { t } = require("./strings");

// ─── Clients ────────────────────────────────────────────────────────────────
const bot = new Telegraf(process.env.BOT_TOKEN);

// Anon client — used for user-initiated reads (stations, fuel status)
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_KEY
);

// Service-role client — bypasses RLS; used for all alert operations and
// any server-side write where the anon key would be blocked by row-level security
const supabaseAdmin = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_KEY
);

// ─── Constants ──────────────────────────────────────────────────────────────
const FUEL_TYPES = ["petrol", "diesel", "kerosene"];
const NOTE_MAX_LENGTH = 200;
const REPORT_COOLDOWN_MS = 2 * 60 * 1000; // 2 minutes between reports per user
const DEFAULT_LANG = "en";
const MAX_REPORT_STATIONS = 20; // Telegram inline keyboard limit is ~100 buttons
const REPORT_THRESHOLD = 10;          // Reports with same status needed to auto-update fuel_status
const REPORT_WINDOW_MS = 2 * 60 * 60 * 1000; // Count reports within this rolling window (2h)

// ─── Structured logger ───────────────────────────────────────────────────────
function log(level, msg, meta = {}) {
  const ts = new Date().toISOString();
  const metaStr = Object.keys(meta).length ? " " + JSON.stringify(meta) : "";
  console[level === "error" ? "error" : "log"](`[${ts}] [${level.toUpperCase()}] ${msg}${metaStr}`);
}

// ─── Rate limiting ───────────────────────────────────────────────────────────
// In-memory cache for the hot path; DB check as fallback after a bot restart.
const reportCooldowns = new Map(); // userId -> last report timestamp (ms)

async function isRateLimited(userId) {
  // Fast path: still warm in memory
  const last = reportCooldowns.get(userId);
  if (last && Date.now() - last < REPORT_COOLDOWN_MS) return true;

  // Cold path: bot may have restarted — check the most recent report in the DB
  try {
    const { data } = await supabase
      .from("community_reports")
      .select("created_at")
      .eq("user_telegram_id", userId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (data?.created_at) {
      const elapsed = Date.now() - new Date(data.created_at).getTime();
      if (elapsed < REPORT_COOLDOWN_MS) {
        // Re-prime in-memory cache so subsequent calls are fast
        reportCooldowns.set(userId, Date.now() - elapsed);
        return true;
      }
    }
  } catch (_) { /* non-critical — fall through and allow the report */ }

  return false;
}

function setReportCooldown(userId) {
  reportCooldowns.set(userId, Date.now());
}

// ─── Session middleware ──────────────────────────────────────────────────────
bot.use(session());

// ─── Consent gate + user touch middleware ────────────────────────────────────
bot.use(async (ctx, next) => {
  // Always allow /start and consent-related callbacks through
  const isStart         = ctx.message?.text?.startsWith("/start");
  const isConsentAction = ctx.callbackQuery?.data?.startsWith("consent_");
  const isLangAction    = ctx.callbackQuery?.data?.startsWith("set_lang_");
  if (isStart || isConsentAction || isLangAction) return next();

  initSession(ctx);

  const consented = await hasConsented(ctx);
  if (!consented) {
    await ctx.replyWithMarkdown(
      t(DEFAULT_LANG, "consent_title"),
      Markup.inlineKeyboard([
        [Markup.button.callback(t(DEFAULT_LANG, "btn_consent_agree"),   "consent_agree")],
        [Markup.button.callback(t(DEFAULT_LANG, "btn_consent_decline"), "consent_decline")],
      ])
    );
    return;
  }

  // Restore lang from DB if session was wiped (bot restart)
  if (!ctx.session.lang || ctx.session.lang === DEFAULT_LANG) {
    const { data } = await supabase
      .from("users").select("lang").eq("telegram_id", ctx.from.id).maybeSingle();
    if (data?.lang) ctx.session.lang = data.lang;
  }

  // Keep user profile fresh (non-blocking)
  touchUser(ctx);

  return next();
});

function initSession(ctx) {
  // Telegraf's session() middleware always provides ctx.session = {}, so
  // `!ctx.session` is always false. Check individual keys instead so that
  // a bot restart (which wipes the in-memory store) is handled gracefully.
  if (!ctx.session)                          ctx.session = {};
  if (ctx.session.lang       === undefined)  ctx.session.lang        = DEFAULT_LANG;
  if (ctx.session.step       === undefined)  ctx.session.step        = null;
  if (ctx.session.reportData === undefined)  ctx.session.reportData  = {};
  if (ctx.session.alertPrefs === undefined)  ctx.session.alertPrefs  = {};
  if (ctx.session.lastLocation === undefined) ctx.session.lastLocation = null;
  if (ctx.session.consented  === undefined)  ctx.session.consented   = false;
}

function getLang(ctx) {
  return ctx.session?.lang || DEFAULT_LANG;
}

// ─── Supabase helpers ────────────────────────────────────────────────────────

async function getStations(lat, lng) {
  const { data, error } = await supabase
    .from("stations")
    .select("*, fuel_status(*)")
    .eq("active", true);
  if (error) throw error;

  if (lat && lng) {
    return data
      .map((s) => ({
        ...s,
        distance_km: haversine(lat, lng, s.latitude, s.longitude),
      }))
      .sort((a, b) => a.distance_km - b.distance_km);
  }
  return data;
}

async function getStation(id) {
  const { data, error } = await supabase
    .from("stations")
    .select("*, fuel_status(*)")
    .eq("id", id)
    .single();
  if (error) throw error;
  return data;
}

async function submitReport({ stationId, userId, fuelType, status, queueLevel, note }) {
  const ft = fuelType.toLowerCase();

  const { error: repErr } = await supabase.from("community_reports").insert({
    station_id: stationId,
    user_telegram_id: userId,
    fuel_type: ft,
    status,
    queue_level: queueLevel,
    note: note || null,
    source: "telegram",
  });
  if (repErr) throw repErr;

  // Count how many users have reported the same status within the rolling window
  const windowStart = new Date(Date.now() - REPORT_WINDOW_MS).toISOString();
  const { count } = await supabase
    .from("community_reports")
    .select("*", { count: "exact", head: true })
    .eq("station_id", stationId)
    .eq("fuel_type", ft)
    .eq("status", status)
    .gte("created_at", windowStart);

  if ((count ?? 0) < REPORT_THRESHOLD) {
    // Not enough consensus yet — store the report but don't update live status
    log("info", "Report logged, threshold not yet met", {
      stationId, ft, status, count, threshold: REPORT_THRESHOLD,
    });
    return { thresholdMet: false, count: count ?? 0 };
  }

  // Threshold met — update the live fuel status
  const { error: updErr } = await supabase.from("fuel_status").upsert({
    station_id: stationId,
    fuel_type: ft,
    status,
    queue_level: queueLevel,
    last_community_update: new Date().toISOString(),
  }, { onConflict: "station_id,fuel_type" });
  if (updErr) throw updErr;

  log("info", "Fuel status updated via community consensus", {
    stationId, ft, status, count,
  });
  return { thresholdMet: true, count: count ?? 0 };
}

async function getUserAlerts(telegramId) {
  // Use service key — anon RLS policies may block reads on user_alerts
  const { data: alerts, error } = await supabaseAdmin
    .from("user_alerts")
    .select("*")
    .eq("telegram_id", telegramId)
    .eq("active", true);

  if (error) {
    log("error", "getUserAlerts DB error", { err: error.message });
    return [];
  }
  if (!alerts?.length) return [];

  // Batch-fetch station names — avoids relying on a PostgREST FK join
  const stationIds = [...new Set(alerts.map((a) => a.station_id))];
  const { data: stations } = await supabaseAdmin
    .from("stations")
    .select("id, name")
    .in("id", stationIds);

  const stationMap = Object.fromEntries((stations || []).map((s) => [s.id, s]));
  return alerts.map((a) => ({ ...a, stations: stationMap[a.station_id] || null }));
}

async function saveUserAlert(telegramId, stationId, fuelType) {
  const ft = fuelType.toLowerCase();

  // Delete any existing row for this combo first (active or not) so we don't
  // need a unique constraint on (telegram_id, station_id, fuel_type).
  await supabaseAdmin
    .from("user_alerts")
    .delete()
    .eq("telegram_id", telegramId)
    .eq("station_id", stationId)
    .eq("fuel_type", ft);

  // Insert a fresh active alert
  const { error } = await supabaseAdmin
    .from("user_alerts")
    .insert({ telegram_id: telegramId, station_id: stationId, fuel_type: ft, active: true });
  if (error) throw error;
}

async function removeUserAlert(telegramId, stationId, fuelType) {
  const { error } = await supabaseAdmin
    .from("user_alerts")
    .delete()
    .eq("telegram_id", telegramId)
    .eq("station_id", stationId)
    .eq("fuel_type", fuelType.toLowerCase());
  if (error) throw error;
}

async function saveUserLocation(telegramId, lat, lng, lang) {
  await supabase.from("users").upsert({
    telegram_id: telegramId,
    last_lat: lat,
    last_lng: lng,
    lang: lang || DEFAULT_LANG,
    updated_at: new Date().toISOString(),
  }, { onConflict: "telegram_id" });
}

async function saveUserLang(telegramId, lang) {
  await supabase.from("users").upsert({
    telegram_id: telegramId,
    lang,
    updated_at: new Date().toISOString(),
  }, { onConflict: "telegram_id" });
}

async function saveUserConsent(ctx) {
  const now  = new Date().toISOString();
  const payload = {
    telegram_id:      ctx.from.id,
    lang:             ctx.session?.lang || DEFAULT_LANG,
    consent_given_at: now,
    updated_at:       now,
  };
  // Try with all fields first; fall back to minimal if new columns don't exist yet
  try {
    const full = {
      ...payload,
      first_name:    ctx.from.first_name || null,
      username:      ctx.from.username   || null,
      first_seen_at: now,
    };
    const { error } = await supabase.from("users").upsert(full, { onConflict: "telegram_id" });
    if (error) throw error;
  } catch (e) {
    log("warn", "saveUserConsent full upsert failed, retrying minimal", { err: e.message });
    const { error: e2 } = await supabase.from("users").upsert(payload, { onConflict: "telegram_id" });
    if (e2) log("error", "saveUserConsent minimal upsert also failed", { err: e2.message });
  }
}

/** Update user profile info on every active interaction (non-blocking). */
function touchUser(ctx) {
  const lang = ctx.session?.lang || DEFAULT_LANG;
  const payload = {
    telegram_id: ctx.from.id,
    lang,
    updated_at:  new Date().toISOString(),
  };
  supabase.from("users")
    .upsert({ ...payload, first_name: ctx.from.first_name || null, username: ctx.from.username || null },
      { onConflict: "telegram_id" })
    .then(({ error }) => {
      if (error) {
        // Retry without new columns if they don't exist
        supabase.from("users").upsert(payload, { onConflict: "telegram_id" }).catch(() => {});
      }
    });
}

/** Returns true if the user has previously consented (session cache → DB). */
async function hasConsented(ctx) {
  // Fast path: cached in session
  if (ctx.session?.consented === true) return true;

  try {
    const { data, error } = await supabase
      .from("users")
      .select("consent_given_at, lang")
      .eq("telegram_id", ctx.from.id)
      .maybeSingle();            // maybeSingle() returns null instead of error when no row

    if (error) {
      // If column doesn't exist yet (migration not run), let the user through
      // so they can re-consent rather than being permanently blocked
      log("warn", "hasConsented DB error — treating as not consented", { err: error.message });
      return false;
    }

    if (data?.consent_given_at) {
      ctx.session.consented = true;
      // Restore lang from DB if session was wiped (e.g. bot restart)
      if (data.lang && !ctx.session.lang) ctx.session.lang = data.lang;
      return true;
    }
  } catch (e) {
    log("error", "hasConsented threw", { err: e.message });
  }
  return false;
}

// ─── Math helpers ────────────────────────────────────────────────────────────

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

function formatDistance(lang, km) {
  if (km < 1) return t(lang, "distance_m", { dist: Math.round(km * 1000) });
  return t(lang, "distance_km", { dist: km.toFixed(1) });
}

// ─── Input helpers ────────────────────────────────────────────────────────────

/** Strip Telegram Markdown special characters to prevent injection */
function sanitizeNote(text) {
  return text.replace(/[*_`\[\]]/g, "").trim();
}

// ─── Status / queue label helpers ─────────────────────────────────────────────

function statusLabel(lang, status) {
  const map = {
    available: t(lang, "status_available"),
    low: t(lang, "status_low"),
    out: t(lang, "status_out"),
  };
  return map[status] || t(lang, "status_unknown");
}

function queueLabel(lang, level) {
  const map = {
    none: t(lang, "queue_none"),
    short: t(lang, "queue_short"),
    medium: t(lang, "queue_medium"),
    long: t(lang, "queue_long"),
  };
  return map[level] || level;
}

function fuelName(lang, fuel) {
  const map = {
    petrol: t(lang, "fuel_petrol"),
    diesel: t(lang, "fuel_diesel"),
    kerosene: t(lang, "fuel_kerosene"),
  };
  return map[fuel.toLowerCase()] || fuel;
}

// ─── Message formatters ──────────────────────────────────────────────────────

function formatStationCard(station, lang, showDistance = false) {
  const fs = station.fuel_status || [];

  const statusLine = FUEL_TYPES.map((f) => {
    const entry = fs.find((x) => x.fuel_type === f);
    const label = entry ? statusLabel(lang, entry.status) : t(lang, "status_unknown");
    const icon = label.split(" ")[0];
    const text = label.split(" ").slice(1).join(" ");
    return `  ${icon} *${fuelName(lang, f)}:* ${text || t(lang, "fuel_unknown")}`;
  }).join("\n");

  const latestReport = fs.length
    ? `${t(lang, "updated_label")} ${new Date(
        Math.max(...fs.map((x) => new Date(x.updated_at || 0)))
      ).toLocaleTimeString("en-ET", { hour: "2-digit", minute: "2-digit" })}`
    : "";

  const queueEntry = fs.find((x) => x.queue_level && x.queue_level !== "none");
  const queueLine = queueEntry
    ? `\n${t(lang, "queue_label")} ${queueLabel(lang, queueEntry.queue_level)}`
    : "";

  const verifiedBadge = station.verified ? " ✅" : " 👥";
  const distLine =
    showDistance && station.distance_km !== undefined
      ? `\n📍 ${formatDistance(lang, station.distance_km)}`
      : "";

  return (
    `⛽ *${station.name}*${verifiedBadge}\n` +
    `${t(lang, "station_area", { area: station.area })}${distLine}\n\n` +
    `${t(lang, "fuel_availability_header")}\n${statusLine}${queueLine}\n\n` +
    `${latestReport}`
  );
}

function mainMenuKeyboard(lang) {
  return Markup.inlineKeyboard([
    [Markup.button.callback(t(lang, "btn_find_nearby"),         "find_nearby")],
    [Markup.button.callback(t(lang, "btn_available_stations"),  "available_stations")],
    [Markup.button.callback(t(lang, "btn_browse_stations"),     "browse_stations")],
    [Markup.button.callback(t(lang, "btn_report"),              "report_start")],
    [Markup.button.callback(t(lang, "btn_alerts"),              "manage_alerts")],
    [Markup.button.callback(t(lang, "btn_how_it_works"),        "how_it_works")],
  ]);
}

function langPickerKeyboard() {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback("🇬🇧 English", "set_lang_en"),
      Markup.button.callback("🇪🇹 አማርኛ", "set_lang_am"),
    ],
  ]);
}

/**
 * Persistent reply keyboard — always visible above the text input.
 * Shows the 6 most-used actions so users never have to hunt for commands.
 */
function persistentKeyboard(lang) {
  return Markup.keyboard([
    [t(lang, "kb_nearby"),    t(lang, "kb_available")],
    [t(lang, "kb_report"),    t(lang, "kb_alerts")   ],
    [t(lang, "kb_stations"),  t(lang, "kb_language") ],
    [t(lang, "kb_help")],
  ]).resize().persistent();
}

// All persistent keyboard button labels (both languages) for routing
const KB_LABELS = new Set([
  ...["en","am"].flatMap((l) => [
    t(l,"kb_nearby"), t(l,"kb_available"), t(l,"kb_report"),
    t(l,"kb_alerts"), t(l,"kb_stations"),  t(l,"kb_language"), t(l,"kb_help"),
  ])
]);

// ─── /start ──────────────────────────────────────────────────────────────────

bot.start(async (ctx) => {
  initSession(ctx);

  // If already consented, skip straight to language picker / menu
  if (await hasConsented(ctx)) {
    await ctx.reply(t(DEFAULT_LANG, "consent_already"));
    await ctx.replyWithMarkdown(t(DEFAULT_LANG, "choose_language"), langPickerKeyboard());
    return;
  }

  // First-time user: show consent screen
  await ctx.replyWithMarkdown(
    t(DEFAULT_LANG, "consent_title"),
    Markup.inlineKeyboard([
      [Markup.button.callback(t(DEFAULT_LANG, "btn_consent_agree"),   "consent_agree")],
      [Markup.button.callback(t(DEFAULT_LANG, "btn_consent_decline"), "consent_decline")],
    ])
  );
});

// ─── Consent actions ─────────────────────────────────────────────────────────

bot.action("consent_agree", async (ctx) => {
  initSession(ctx);
  await ctx.answerCbQuery();
  ctx.session.consented = true;
  await saveUserConsent(ctx).catch(() => {});
  // Proceed to language picker
  await ctx.replyWithMarkdown(t(DEFAULT_LANG, "choose_language"), langPickerKeyboard());
});

bot.action("consent_decline", async (ctx) => {
  initSession(ctx);
  await ctx.answerCbQuery();
  ctx.session.consented = false;
  await ctx.reply(t(DEFAULT_LANG, "consent_declined"));
});

// ─── Language selection ───────────────────────────────────────────────────────

["en", "am"].forEach((lang) => {
  bot.action(`set_lang_${lang}`, async (ctx) => {
    initSession(ctx);
    await ctx.answerCbQuery();

    // Guard: must have consented before proceeding
    if (!await hasConsented(ctx)) {
      await ctx.replyWithMarkdown(
        t(DEFAULT_LANG, "consent_title"),
        Markup.inlineKeyboard([
          [Markup.button.callback(t(DEFAULT_LANG, "btn_consent_agree"),   "consent_agree")],
          [Markup.button.callback(t(DEFAULT_LANG, "btn_consent_decline"), "consent_decline")],
        ])
      );
      return;
    }

    ctx.session.lang = lang;
    await saveUserLang(ctx.from.id, lang).catch(() => {});

    await ctx.reply(t(lang, "language_set"), persistentKeyboard(lang));
    const name = ctx.from.first_name || "there";
    await ctx.replyWithMarkdown(
      t(lang, "welcome", { name }),
      mainMenuKeyboard(lang)
    );
  });
});

// ─── /lang ───────────────────────────────────────────────────────────────────

bot.command("lang", async (ctx) => {
  initSession(ctx);
  await ctx.replyWithMarkdown(
    t(DEFAULT_LANG, "choose_language"),
    langPickerKeyboard()
  );
});

// ─── /help ───────────────────────────────────────────────────────────────────

bot.help(async (ctx) => {
  initSession(ctx);
  await ctx.replyWithMarkdown(t(getLang(ctx), "help_text"));
});

// ─── Find Nearby ─────────────────────────────────────────────────────────────

bot.command("nearby", async (ctx) => {
  initSession(ctx);
  await askForLocation(ctx);
});

bot.action("find_nearby", async (ctx) => {
  initSession(ctx);
  await ctx.answerCbQuery();
  await askForLocation(ctx);
});

async function askForLocation(ctx) {
  const lang = getLang(ctx);
  await ctx.reply(
    t(lang, "share_location_prompt"),
    Markup.keyboard([
      [Markup.button.locationRequest(t(lang, "btn_share_location"))],
      [Markup.button.text("❌ Cancel")],
    ])
      .resize()
      .oneTime()
  );
  ctx.session.step = "awaiting_location";
}

bot.on("location", async (ctx) => {
  initSession(ctx);
  const lang = getLang(ctx);
  const { latitude: lat, longitude: lng } = ctx.message.location;
  ctx.session.lastLocation = { lat, lng };
  await saveUserLocation(ctx.from.id, lat, lng, lang).catch(() => {});

  await ctx.reply(t(lang, "searching"), Markup.removeKeyboard());

  try {
    const stations = await getStations(lat, lng);
    const top5 = stations.slice(0, 5);

    if (!top5.length) {
      await ctx.reply(t(lang, "no_stations_nearby"));
      return;
    }

    await ctx.replyWithMarkdown(t(lang, "nearest_stations"));

    for (const s of top5) {
      const card = formatStationCard(s, lang, true);
      await ctx.replyWithMarkdown(
        card,
        Markup.inlineKeyboard([
          [
            Markup.button.callback(t(lang, "btn_report_status"), `report_at_${s.id}`),
            Markup.button.callback(t(lang, "btn_alert_me"), `alert_station_${s.id}`),
          ],
          [
            Markup.button.url(
              t(lang, "btn_get_directions"),
              `https://www.google.com/maps/dir/?api=1&destination=${s.latitude},${s.longitude}`
            ),
          ],
        ])
      );
    }

    await ctx.replyWithMarkdown(
      t(lang, "nearby_footer"),
      Markup.inlineKeyboard([
        [Markup.button.callback(t(lang, "btn_browse_all"), "browse_stations")],
        [Markup.button.callback(t(lang, "btn_main_menu"), "main_menu")],
      ])
    );
  } catch (err) {
    log("error", "find_nearby error", { userId: ctx.from?.id, err: err.message });
    await ctx.reply(t(lang, "error_generic"));
  }
});

// ─── Available Stations ───────────────────────────────────────────────────────

bot.command("available", async (ctx) => {
  initSession(ctx);
  await showAvailableStations(ctx);
});

bot.action("available_stations", async (ctx) => {
  initSession(ctx);
  await ctx.answerCbQuery();
  await showAvailableStations(ctx);
});

/** Show the fuel-type filter buttons for the Available Now view. */
async function showAvailableStations(ctx) {
  const lang = getLang(ctx);
  await ctx.replyWithMarkdown(
    t(lang, "available_stations_title"),
    Markup.inlineKeyboard([
      [
        Markup.button.callback(t(lang, "btn_filter_all"),      "avail_filter_all"),
        Markup.button.callback(t(lang, "btn_filter_petrol"),   "avail_filter_petrol"),
      ],
      [
        Markup.button.callback(t(lang, "btn_filter_diesel"),   "avail_filter_diesel"),
        Markup.button.callback(t(lang, "btn_filter_kerosene"), "avail_filter_kerosene"),
      ],
    ])
  );
}

// Filter buttons trigger the station list
["all", ...FUEL_TYPES].forEach((fuel) => {
  bot.action(`avail_filter_${fuel}`, async (ctx) => {
    initSession(ctx);
    await ctx.answerCbQuery();
    await sendAvailablePage(ctx, fuel, 0);
  });
});

// Pagination for Available Now view
bot.action(/^avail_page_(.+)_(\d+)$/, async (ctx) => {
  initSession(ctx);
  await ctx.answerCbQuery();
  await sendAvailablePage(ctx, ctx.match[1], parseInt(ctx.match[2], 10));
});

/**
 * Renders one page of stations that currently have fuel (available OR low).
 * fuel = "all" | "petrol" | "diesel" | "kerosene"
 */
async function sendAvailablePage(ctx, fuel, page) {
  const lang = getLang(ctx);
  try {
    const loc      = ctx.session.lastLocation;
    const stations = await getStations(loc?.lat, loc?.lng);

    // Keep only stations with at least one fuel entry at available/low status
    const withFuel = fuel === "all"
      ? stations.filter((s) =>
          (s.fuel_status || []).some((f) => f.status === "available" || f.status === "low")
        )
      : stations.filter((s) => {
          const entry = (s.fuel_status || []).find((f) => f.fuel_type === fuel);
          return entry && (entry.status === "available" || entry.status === "low");
        });

    const fuelLabel = fuel === "all" ? t(lang, "btn_filter_all") : fuelName(lang, fuel);

    if (!withFuel.length) {
      await ctx.replyWithMarkdown(
        t(lang, "no_available_stations", { fuel: fuelLabel }),
        Markup.inlineKeyboard([
          [Markup.button.callback(t(lang, "btn_alerts"),    "manage_alerts")],
          [Markup.button.callback(t(lang, "btn_main_menu"), "main_menu")],
        ])
      );
      return;
    }

    const total = withFuel.length;
    const start = page * PAGE_SIZE;
    const slice = withFuel.slice(start, start + PAGE_SIZE);

    // Show count header on first page only
    if (page === 0) {
      await ctx.replyWithMarkdown(
        t(lang, "available_count", { count: total, fuel: fuelLabel })
      );
    }

    for (const s of slice) {
      await ctx.replyWithMarkdown(
        formatStationCard(s, lang, /* showDistance */ loc && s.distance_km !== undefined),
        Markup.inlineKeyboard([
          [
            Markup.button.callback(t(lang, "btn_report_status"), `report_at_${s.id}`),
            Markup.button.callback(t(lang, "btn_alert_me"),       `alert_station_${s.id}`),
          ],
          ...(s.latitude && s.longitude ? [[
            Markup.button.url(
              t(lang, "btn_get_directions"),
              `https://www.google.com/maps/dir/?api=1&destination=${s.latitude},${s.longitude}`
            ),
          ]] : []),
        ])
      );
    }

    const shown     = Math.min(start + PAGE_SIZE, total);
    const remaining = total - shown;

    if (remaining > 0) {
      await ctx.replyWithMarkdown(
        t(lang, "browse_showing", { from: start + 1, to: shown, total }),
        Markup.inlineKeyboard([
          [Markup.button.callback(
            t(lang, "btn_load_more", { n: Math.min(remaining, PAGE_SIZE) }),
            `avail_page_${fuel}_${page + 1}`
          )],
          [Markup.button.callback(t(lang, "btn_main_menu"), "main_menu")],
        ])
      );
    } else {
      await ctx.replyWithMarkdown(
        t(lang, "browse_end", { total }),
        Markup.inlineKeyboard([
          [Markup.button.callback(t(lang, "btn_main_menu"), "main_menu")],
        ])
      );
    }
  } catch (err) {
    log("error", "sendAvailablePage error", { fuel, page, err: err.message });
    await ctx.reply(t(lang, "error_load_stations"));
  }
}

// ─── Browse All Stations ─────────────────────────────────────────────────────

const PAGE_SIZE = 5; // stations per page in browse view

bot.command("stations", async (ctx) => {
  initSession(ctx);
  await showStationList(ctx);
});

bot.action("browse_stations", async (ctx) => {
  initSession(ctx);
  await ctx.answerCbQuery();
  await showStationList(ctx);
});

async function showStationList(ctx) {
  const lang = getLang(ctx);
  try {
    const loc = ctx.session.lastLocation;
    const stations = await getStations(loc?.lat, loc?.lng);
    if (!stations.length) {
      await ctx.reply(t(lang, "error_load_stations"));
      return;
    }

    // Store the full list in session so pagination doesn't re-fetch
    ctx.session.browseList   = stations.map((s) => s.id);
    ctx.session.browseFuel   = "all";
    ctx.session.browsePage   = 0;

    const hint = loc ? "" : `\n\n${t(lang, "no_location_hint")}`;

    await ctx.replyWithMarkdown(
      t(lang, "all_stations_title") + hint,
      Markup.inlineKeyboard([
        [
          Markup.button.callback(t(lang, "btn_filter_all"),      "list_filter_all"),
          Markup.button.callback(t(lang, "btn_filter_petrol"),   "list_filter_petrol"),
        ],
        [
          Markup.button.callback(t(lang, "btn_filter_diesel"),   "list_filter_diesel"),
          Markup.button.callback(t(lang, "btn_filter_kerosene"), "list_filter_kerosene"),
        ],
      ])
    );
  } catch (err) {
    log("error", "showStationList error", { err: err.message });
    await ctx.reply(t(lang, "error_load_stations"));
  }
}

/** Sends one page of station cards and a Load more button if needed. */
async function sendBrowsePage(ctx, stations, page, fuel) {
  const lang  = getLang(ctx);
  const loc   = ctx.session.lastLocation;
  const start = page * PAGE_SIZE;
  const slice = stations.slice(start, start + PAGE_SIZE);
  const total = stations.length;

  for (const s of slice) {
    const hasCoords = s.latitude && s.longitude;
    await ctx.replyWithMarkdown(
      formatStationCard(s, lang, /* showDistance */ loc && s.distance_km !== undefined),
      Markup.inlineKeyboard([
        [
          Markup.button.callback(t(lang, "btn_report_status"), `report_at_${s.id}`),
          Markup.button.callback(t(lang, "btn_alert_me"),       `alert_station_${s.id}`),
        ],
        ...(hasCoords ? [[
          Markup.button.url(
            t(lang, "btn_get_directions"),
            `https://www.google.com/maps/dir/?api=1&destination=${s.latitude},${s.longitude}`
          ),
        ]] : []),
      ])
    );
  }

  const shown = Math.min(start + PAGE_SIZE, total);
  const remaining = total - shown;

  if (remaining > 0) {
    const nextBatch = Math.min(remaining, PAGE_SIZE);
    await ctx.replyWithMarkdown(
      t(lang, "browse_showing", { from: start + 1, to: shown, total }),
      Markup.inlineKeyboard([
        [Markup.button.callback(
          t(lang, "btn_load_more", { n: nextBatch }),
          `list_page_${fuel}_${page + 1}`
        )],
        [Markup.button.callback(t(lang, "btn_main_menu"), "main_menu")],
      ])
    );
  } else {
    await ctx.replyWithMarkdown(
      t(lang, "browse_end", { total }),
      Markup.inlineKeyboard([
        [Markup.button.callback(t(lang, "btn_main_menu"), "main_menu")],
      ])
    );
  }
}

// Filter buttons — page 0
FUEL_TYPES.concat(["all"]).forEach((fuel) => {
  bot.action(`list_filter_${fuel}`, async (ctx) => {
    initSession(ctx);
    await ctx.answerCbQuery();
    const lang = getLang(ctx);
    try {
      const loc      = ctx.session.lastLocation;
      const stations = await getStations(loc?.lat, loc?.lng);
      const filtered =
        fuel === "all"
          ? stations
          : stations.filter((s) => {
              const entry = (s.fuel_status || []).find((f) => f.fuel_type === fuel);
              return entry && entry.status !== "out";
            });

      if (!filtered.length) {
        await ctx.reply(t(lang, "no_fuel_for_type", { fuel: fuelName(lang, fuel) }));
        return;
      }

      // Cache IDs for pagination
      ctx.session.browseCache = filtered.reduce((m, s) => { m[s.id] = s; return m; }, {});
      ctx.session.browseFuel  = fuel;
      ctx.session.browsePage  = 0;

      await sendBrowsePage(ctx, filtered, 0, fuel);
    } catch (err) {
      log("error", "list_filter error", { fuel, err: err.message });
      await ctx.reply(t(lang, "error_load_stations"));
    }
  });
});

// "Load more" pagination button — list_page_{fuel}_{page}
bot.action(/^list_page_(.+)_(\d+)$/, async (ctx) => {
  initSession(ctx);
  await ctx.answerCbQuery();
  const lang = getLang(ctx);
  const fuel = ctx.match[1];
  const page = parseInt(ctx.match[2], 10);

  try {
    const loc      = ctx.session.lastLocation;
    const stations = await getStations(loc?.lat, loc?.lng);
    const filtered =
      fuel === "all"
        ? stations
        : stations.filter((s) => {
            const entry = (s.fuel_status || []).find((f) => f.fuel_type === fuel);
            return entry && entry.status !== "out";
          });

    if (!filtered.length) {
      await ctx.reply(t(lang, "no_fuel_for_type", { fuel: fuelName(lang, fuel) }));
      return;
    }

    await sendBrowsePage(ctx, filtered, page, fuel);
  } catch (err) {
    log("error", "list_page error", { fuel, page, err: err.message });
    await ctx.reply(t(lang, "error_load_stations"));
  }
});

// ─── Report Flow ─────────────────────────────────────────────────────────────

bot.command("report", async (ctx) => {
  initSession(ctx);
  await startReportFlow(ctx, null);
});

bot.action("report_start", async (ctx) => {
  initSession(ctx);
  await ctx.answerCbQuery();
  await startReportFlow(ctx, null);
});

bot.action(/^report_at_(.+)$/, async (ctx) => {
  initSession(ctx);
  await ctx.answerCbQuery();
  await startReportFlow(ctx, ctx.match[1]);
});

async function startReportFlow(ctx, preselectedStationId) {
  const lang = getLang(ctx);
  ctx.session.step = "report_select_station";
  ctx.session.reportData = {};

  if (preselectedStationId) {
    ctx.session.reportData.stationId = preselectedStationId;
    await askFuelType(ctx);
    return;
  }

  try {
    const loc = ctx.session.lastLocation;
    const stations = await getStations(loc?.lat, loc?.lng);

    // Limit to MAX_REPORT_STATIONS — Telegram rejects messages with too many buttons
    const limited = stations.slice(0, MAX_REPORT_STATIONS);
    const showHint = stations.length > MAX_REPORT_STATIONS;

    const buttons = limited.map((s) => {
      const distPart = s.distance_km !== undefined
        ? ` · ${formatDistance(lang, s.distance_km)}`
        : ` · ${s.area}`;
      return [Markup.button.callback(`⛽ ${s.name}${distPart}`, `rpt_st_${s.id}`)];
    });
    buttons.push([Markup.button.callback(t(lang, "btn_cancel"), "main_menu")]);

    const hint = showHint ? `\n\n${t(lang, "report_showing_top")}` : "";
    await ctx.replyWithMarkdown(
      t(lang, "report_title") + hint,
      Markup.inlineKeyboard(buttons)
    );
  } catch (err) {
    log("error", "startReportFlow error", { err: err.message });
    await ctx.reply(t(lang, "error_load_stations"));
  }
}

bot.action(/^rpt_st_(.+)$/, async (ctx) => {
  initSession(ctx);
  await ctx.answerCbQuery();
  ctx.session.reportData.stationId = ctx.match[1];
  await askFuelType(ctx);
});

async function askFuelType(ctx) {
  const lang = getLang(ctx);
  ctx.session.step = "report_select_fuel";
  await ctx.replyWithMarkdown(
    t(lang, "which_fuel"),
    Markup.inlineKeyboard([
      [
        Markup.button.callback(t(lang, "btn_filter_petrol"), "rpt_fuel_petrol"),
        Markup.button.callback(t(lang, "btn_filter_diesel"), "rpt_fuel_diesel"),
        Markup.button.callback(t(lang, "btn_filter_kerosene"), "rpt_fuel_kerosene"),
      ],
      [Markup.button.callback(t(lang, "btn_cancel"), "main_menu")],
    ])
  );
}

FUEL_TYPES.forEach((fuel) => {
  bot.action(`rpt_fuel_${fuel}`, async (ctx) => {
    initSession(ctx);
    await ctx.answerCbQuery();
    const lang = getLang(ctx);
    ctx.session.reportData.fuelType = fuel;
    ctx.session.step = "report_select_status";

    await ctx.replyWithMarkdown(
      t(lang, "fuel_availability_q", { fuel: fuelName(lang, fuel) }),
      Markup.inlineKeyboard([
        [Markup.button.callback(t(lang, "btn_available"), "rpt_status_available")],
        [Markup.button.callback(t(lang, "btn_running_low"), "rpt_status_low")],
        [Markup.button.callback(t(lang, "btn_out_of_stock"), "rpt_status_out")],
        [Markup.button.callback(t(lang, "btn_cancel"), "main_menu")],
      ])
    );
  });
});

["available", "low", "out"].forEach((status) => {
  bot.action(`rpt_status_${status}`, async (ctx) => {
    initSession(ctx);
    await ctx.answerCbQuery();
    const lang = getLang(ctx);
    ctx.session.reportData.status = status;
    ctx.session.step = "report_select_queue";

    await ctx.replyWithMarkdown(
      t(lang, "how_long_queue"),
      Markup.inlineKeyboard([
        [Markup.button.callback(t(lang, "btn_no_queue"), "rpt_q_none")],
        [Markup.button.callback(t(lang, "btn_short_queue"), "rpt_q_short")],
        [Markup.button.callback(t(lang, "btn_medium_queue"), "rpt_q_medium")],
        [Markup.button.callback(t(lang, "btn_long_queue"), "rpt_q_long")],
        [Markup.button.callback(t(lang, "btn_cancel"), "main_menu")],
      ])
    );
  });
});

["none", "short", "medium", "long"].forEach((level) => {
  bot.action(`rpt_q_${level}`, async (ctx) => {
    initSession(ctx);
    await ctx.answerCbQuery();
    const lang = getLang(ctx);
    ctx.session.reportData.queueLevel = level;
    ctx.session.step = "report_add_note";

    await ctx.replyWithMarkdown(
      t(lang, "add_note_prompt"),
      Markup.inlineKeyboard([
        [Markup.button.callback(t(lang, "btn_skip"), "rpt_note_skip")],
        [Markup.button.callback(t(lang, "btn_cancel"), "main_menu")],
      ])
    );
  });
});

bot.action("rpt_note_skip", async (ctx) => {
  initSession(ctx);
  await ctx.answerCbQuery();
  ctx.session.reportData.note = null;
  await submitReportAndConfirm(ctx);
});

bot.on("text", async (ctx, next) => {
  initSession(ctx);
  const lang = getLang(ctx);
  const text = ctx.message.text;

  // ── Note input during report flow ────────────────────────────────────────
  if (ctx.session.step === "report_add_note" && !KB_LABELS.has(text)) {
    if (text.length > NOTE_MAX_LENGTH) {
      await ctx.reply(t(lang, "note_too_long"));
      return;
    }
    ctx.session.reportData.note = sanitizeNote(text);
    await submitReportAndConfirm(ctx);
    return;
  }

  // ── Cancel button (location request keyboard) ────────────────────────────
  if (text === "❌ Cancel") {
    ctx.session.step = null;
    await ctx.reply(t(lang, "cancelled"), persistentKeyboard(lang));
    await ctx.replyWithMarkdown(t(lang, "back_to_menu"), mainMenuKeyboard(lang));
    return;
  }

  // ── Persistent keyboard routing ───────────────────────────────────────────
  if (text === t(lang, "kb_nearby")    || text === t("en", "kb_nearby")    || text === t("am", "kb_nearby")) {
    ctx.session.step = null;
    return askForLocation(ctx);
  }
  if (text === t(lang, "kb_available") || text === t("en", "kb_available") || text === t("am", "kb_available")) {
    ctx.session.step = null;
    return showAvailableStations(ctx);
  }
  if (text === t(lang, "kb_report")   || text === t("en", "kb_report")   || text === t("am", "kb_report")) {
    ctx.session.step = null;
    return startReportFlow(ctx, null);
  }
  if (text === t(lang, "kb_stations") || text === t("en", "kb_stations") || text === t("am", "kb_stations")) {
    ctx.session.step = null;
    return showStationList(ctx);
  }
  if (text === t(lang, "kb_alerts")   || text === t("en", "kb_alerts")   || text === t("am", "kb_alerts")) {
    ctx.session.step = null;
    return showAlertMenu(ctx);
  }
  if (text === t(lang, "kb_language") || text === t("en", "kb_language") || text === t("am", "kb_language")) {
    ctx.session.step = null;
    await ctx.replyWithMarkdown(t(DEFAULT_LANG, "choose_language"), langPickerKeyboard());
    return;
  }
  if (text === t(lang, "kb_help")     || text === t("en", "kb_help")     || text === t("am", "kb_help")) {
    ctx.session.step = null;
    await ctx.replyWithMarkdown(t(lang, "help_text"));
    return;
  }

  return next();
});

async function submitReportAndConfirm(ctx) {
  const lang = getLang(ctx);
  const d = ctx.session.reportData || {};

  // Guard: required fields missing — most likely the bot restarted mid-flow.
  // Reset the flow and ask the user to start over.
  if (!d.stationId || !d.fuelType || !d.status || !d.queueLevel) {
    ctx.session.step       = null;
    ctx.session.reportData = {};
    await ctx.reply(t(lang, "error_generic"));
    await ctx.replyWithMarkdown(t(lang, "back_to_menu"), mainMenuKeyboard(lang));
    return;
  }

  if (await isRateLimited(ctx.from.id)) {
    await ctx.reply(t(lang, "rate_limited"));
    return;
  }

  try {
    const station = await getStation(d.stationId);
    if (!station) throw new Error("Station not found");
    const result = await submitReport({
      stationId: d.stationId,
      userId: ctx.from.id,
      fuelType: d.fuelType,
      status: d.status,
      queueLevel: d.queueLevel,
      note: d.note,
    });

    setReportCooldown(ctx.from.id);

    const noteLine = d.note ? t(lang, "note_line", { note: d.note }) : "";

    if (!result.thresholdMet) {
      const remaining = REPORT_THRESHOLD - result.count;
      const pendingNote = lang === "am"
        ? `\n\n_📊 ${result.count} ሪፖርቶች ተመዝግበዋል። ሁኔታው ለመቀየር ${remaining} ተጨማሪ ያስፈልጋል።_`
        : `\n\n_📊 ${result.count} report${result.count !== 1 ? "s" : ""} recorded. ${remaining} more needed before the status updates._`;

      await ctx.replyWithMarkdown(
        t(lang, "report_success", {
          station: station.name,
          fuel: fuelName(lang, d.fuelType),
          status: statusLabel(lang, d.status),
          queue: queueLabel(lang, d.queueLevel),
          note: noteLine,
        }) + pendingNote,
        Markup.inlineKeyboard([
          [Markup.button.callback(t(lang, "btn_report_another"), "report_start")],
          [Markup.button.callback(t(lang, "btn_main_menu"), "main_menu")],
        ])
      );
    } else {
      await ctx.replyWithMarkdown(
        t(lang, "report_success", {
          station: station.name,
          fuel: fuelName(lang, d.fuelType),
          status: statusLabel(lang, d.status),
          queue: queueLabel(lang, d.queueLevel),
          note: noteLine,
        }),
        Markup.inlineKeyboard([
          [Markup.button.callback(t(lang, "btn_report_another"), "report_start")],
          [Markup.button.callback(t(lang, "btn_main_menu"), "main_menu")],
        ])
      );
      await triggerAlerts(d.stationId, d.fuelType, d.status, station.name, station.latitude, station.longitude);
    }

    ctx.session.step = null;
    ctx.session.reportData = {};
  } catch (err) {
    log("error", "submitReport error", { userId: ctx.from?.id, err: err.message });
    await ctx.reply(t(lang, "error_submit_report"));
  }
}

// ─── Alert System ────────────────────────────────────────────────────────────

bot.command("alerts", async (ctx) => {
  initSession(ctx);
  await showAlertMenu(ctx);
});

bot.action("manage_alerts", async (ctx) => {
  initSession(ctx);
  await ctx.answerCbQuery();
  await showAlertMenu(ctx);
});

bot.action(/^alert_station_(.+)$/, async (ctx) => {
  initSession(ctx);
  await ctx.answerCbQuery();
  const lang = getLang(ctx);
  const stationId = ctx.match[1];
  ctx.session.alertStationId = stationId;

  await ctx.replyWithMarkdown(
    t(lang, "alert_me_title"),
    Markup.inlineKeyboard([
      [
        Markup.button.callback(t(lang, "btn_filter_petrol"), `alert_set_${stationId}_petrol`),
        Markup.button.callback(t(lang, "btn_filter_diesel"), `alert_set_${stationId}_diesel`),
        Markup.button.callback(t(lang, "btn_filter_kerosene"), `alert_set_${stationId}_kerosene`),
      ],
      [Markup.button.callback(t(lang, "btn_all_fuels"), `alert_set_${stationId}_all`)],
      [Markup.button.callback(t(lang, "btn_cancel"), "main_menu")],
    ])
  );
});

bot.action(/^alert_set_(.+)_(petrol|diesel|kerosene|all)$/, async (ctx) => {
  initSession(ctx);
  await ctx.answerCbQuery();
  const lang = getLang(ctx);
  const [, stationId, fuel] = ctx.match;

  try {
    const station = await getStation(stationId);
    if (fuel === "all") {
      for (const f of FUEL_TYPES) {
        await saveUserAlert(ctx.from.id, stationId, f);
      }
      await ctx.replyWithMarkdown(
        t(lang, "alert_set_all", { station: station.name }),
        Markup.inlineKeyboard([[Markup.button.callback(t(lang, "btn_main_menu"), "main_menu")]])
      );
    } else {
      await saveUserAlert(ctx.from.id, stationId, fuel);
      await ctx.replyWithMarkdown(
        t(lang, "alert_set_fuel", {
          fuel: fuelName(lang, fuel),
          station: station.name,
        }),
        Markup.inlineKeyboard([[Markup.button.callback(t(lang, "btn_main_menu"), "main_menu")]])
      );
    }
  } catch (err) {
    log("error", "alert_set error", { userId: ctx.from?.id, err: err.message });
    await ctx.reply(t(lang, "error_save_alert"));
  }
});

async function showAlertMenu(ctx) {
  const lang = getLang(ctx);
  try {
    const alerts = await getUserAlerts(ctx.from.id);

    if (!alerts.length) {
      await ctx.replyWithMarkdown(
        t(lang, "no_alerts"),
        Markup.inlineKeyboard([
          [Markup.button.callback(t(lang, "btn_browse_stations_cta"), "browse_stations")],
          [Markup.button.callback(t(lang, "btn_main_menu"), "main_menu")],
        ])
      );
      return;
    }

    let text = t(lang, "active_alerts_header");
    const buttons = [];

    for (const a of alerts) {
      // Station name comes from the join in getUserAlerts — no extra DB call needed
      const stationName = a.stations?.name || "Unknown Station";
      const fuel        = fuelName(lang, a.fuel_type);
      text += t(lang, "alert_entry", { station: stationName, fuel });
      buttons.push([
        Markup.button.callback(
          t(lang, "btn_remove_alert", { station: stationName, fuel }),
          `alert_remove_${a.station_id}_${a.fuel_type}`
        ),
      ]);
    }

    buttons.push([Markup.button.callback(t(lang, "btn_main_menu"), "main_menu")]);
    await ctx.replyWithMarkdown(text, Markup.inlineKeyboard(buttons));
  } catch (err) {
    log("error", "showAlertMenu error", { userId: ctx.from?.id, err: err.message });
    await ctx.reply(t(lang, "error_load_alerts"));
  }
}

bot.action(/^alert_remove_(.+)_(petrol|diesel|kerosene)$/, async (ctx) => {
  initSession(ctx);
  await ctx.answerCbQuery();
  const lang = getLang(ctx);
  const [, stationId, fuelType] = ctx.match;
  try {
    await removeUserAlert(ctx.from.id, stationId, fuelType);
    await ctx.reply(t(lang, "alert_removed"));
    await showAlertMenu(ctx);
  } catch (err) {
    log("error", "alert_remove error", { userId: ctx.from?.id, err: err.message });
    await ctx.reply(t(lang, "error_remove_alert"));
  }
});

/**
 * Notify users with active alerts when fuel becomes available.
 * Sends in their saved language if available, otherwise English.
 */
async function triggerAlerts(stationId, fuelType, newStatus, stationName, lat, lng) {
  if (newStatus !== "available") return;

  try {
    // Service key — anon RLS would block this server-side read
    const { data: alerts, error: alertErr } = await supabaseAdmin
      .from("user_alerts")
      .select("telegram_id")
      .eq("station_id", stationId)
      .eq("fuel_type", fuelType.toLowerCase())
      .eq("active", true);

    if (alertErr) { log("error", "triggerAlerts read error", { err: alertErr.message }); return; }
    if (!alerts?.length) return;

    log("info", "Triggering alerts", { stationId, fuelType, count: alerts.length });

    // Fetch user language preferences in one query
    const ids = alerts.map((a) => a.telegram_id);
    const { data: users } = await supabaseAdmin
      .from("users")
      .select("telegram_id, lang")
      .in("telegram_id", ids);

    const langMap = {};
    (users || []).forEach((u) => { langMap[u.telegram_id] = u.lang || DEFAULT_LANG; });

    const notified = [];
    for (const alert of alerts) {
      const userLang = langMap[alert.telegram_id] || DEFAULT_LANG;
      try {
        await bot.telegram.sendMessage(
          alert.telegram_id,
          t(userLang, "fuel_alert_msg", {
            fuel: fuelName(userLang, fuelType),
            station: stationName,
          }),
          {
            parse_mode: "Markdown",
            ...Markup.inlineKeyboard([
              [
                Markup.button.url(
                  t(userLang, "btn_get_directions"),
                  lat && lng
                    ? `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`
                    : `https://maps.google.com/?q=${encodeURIComponent(stationName + " Addis Ababa")}`
                ),
              ],
              [
                Markup.button.callback(
                  t(userLang, "btn_report_status"),
                  `report_at_${stationId}`
                ),
              ],
            ]),
          }
        );
        notified.push(alert.telegram_id);
      } catch (e) {
        // 403 = user blocked the bot; other errors are network/rate-limit issues
        const code = e.response?.error_code || e.code;
        if (code !== 403) {
          log("warn", "Alert send failed", { userId: alert.telegram_id, code, msg: e.message });
        }
      }
      // Stay well under Telegram's 30 messages/second global limit
      await new Promise((r) => setTimeout(r, 50));
    }

    // Deactivate alerts that were successfully sent — prevents repeat spam
    if (notified.length) {
      const { error: deactivateErr } = await supabaseAdmin
        .from("user_alerts")
        .update({ active: false })
        .eq("station_id", stationId)
        .eq("fuel_type", fuelType.toLowerCase())
        .in("telegram_id", notified);
      if (deactivateErr) {
        log("error", "Alert deactivation failed", { err: deactivateErr.message });
      } else {
        log("info", "Alerts deactivated", { count: notified.length, stationId, fuelType });
      }
    }
  } catch (err) {
    log("error", "Alert trigger error", { err: err.message });
  }
}

// ─── How It Works ────────────────────────────────────────────────────────────

bot.action("how_it_works", async (ctx) => {
  initSession(ctx);
  await ctx.answerCbQuery();
  const lang = getLang(ctx);
  await ctx.replyWithMarkdown(
    t(lang, "how_it_works"),
    Markup.inlineKeyboard([[Markup.button.callback(t(lang, "btn_main_menu"), "main_menu")]])
  );
});

// ─── Main menu action ────────────────────────────────────────────────────────

bot.action("main_menu", async (ctx) => {
  initSession(ctx);
  await ctx.answerCbQuery();
  const lang = getLang(ctx);
  ctx.session.step = null;
  ctx.session.reportData = {};
  await ctx.replyWithMarkdown(t(lang, "main_menu_title"), mainMenuKeyboard(lang));
});

// ─── Scheduled: stale data nudge ─────────────────────────────────────────────

cron.schedule("*/30 * * * *", async () => {
  log("info", "CRON: checking for stale station data");
  try {
    const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    const { data: stale } = await supabaseAdmin
      .from("fuel_status")
      .select("station_id, stations(name, area)")
      .lt("updated_at", twoHoursAgo)
      .limit(3);

    if (!stale?.length) return;

    const sixHoursAgo = new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString();
    const { data: activeUsers } = await supabaseAdmin
      .from("users")
      .select("telegram_id, lang")
      .gt("updated_at", sixHoursAgo)
      .limit(50);

    if (!activeUsers?.length) return;

    const sample = activeUsers.slice(0, 5);
    for (const user of sample) {
      const staleStation = stale[Math.floor(Math.random() * stale.length)];
      const name = staleStation.stations?.name;
      if (!name) continue;

      const userLang = user.lang || DEFAULT_LANG;
      try {
        await bot.telegram.sendMessage(
          user.telegram_id,
          t(userLang, "stale_nudge", {
            station: name,
            area: staleStation.stations.area,
          }),
          {
            parse_mode: "Markdown",
            ...Markup.inlineKeyboard([
              [Markup.button.callback(t(userLang, "btn_report_now"), `report_at_${staleStation.station_id}`)],
              [Markup.button.callback(t(userLang, "btn_not_now"), "main_menu")],
            ]),
          }
        );
      } catch (e) {
        // user may have blocked the bot
      }
    }
  } catch (err) {
    log("error", "CRON stale nudge error", { err: err.message });
  }
});

// ─── /menu command ───────────────────────────────────────────────────────────

bot.command("menu", async (ctx) => {
  initSession(ctx);
  const lang = getLang(ctx);
  ctx.session.step = null;
  ctx.session.reportData = {};
  await ctx.replyWithMarkdown(t(lang, "main_menu_title"), mainMenuKeyboard(lang));
});

// ─── Error handler ────────────────────────────────────────────────────────────

bot.catch(async (err, ctx) => {
  log("error", "Unhandled bot error", { update: ctx.updateType, err: err.message });
  try {
    const lang = getLang(ctx);
    await ctx.reply(t(lang, "error_generic"));
  } catch (_) { /* ignore reply failures */ }
});

// ─── Launch ───────────────────────────────────────────────────────────────────

bot.launch().then(async () => {
  log("info", `FuelETH Bot running as @${bot.botInfo?.username || "FuelETHBot"}`);

  // Register commands — this creates the "Menu" button next to the text input
  await bot.telegram.setMyCommands([
    { command: "start",     description: "🏠 Main menu"                            },
    { command: "nearby",    description: "📍 Find fuel near my location"         },
    { command: "available", description: "🟢 Stations with fuel available now"   },
    { command: "stations",  description: "🔍 Browse all stations"                },
    { command: "report",    description: "📢 Report fuel status at a station"    },
    { command: "alerts",    description: "🔔 Manage my fuel alerts"              },
    { command: "lang",      description: "🌐 Change language / ቋንቋ ቀይር"        },
    { command: "help",      description: "❓ Help & status icons guide"          },
  ]);
  log("info", "Bot commands registered (Menu button active)");
});

process.once("SIGINT",  () => bot.stop("SIGINT"));
process.once("SIGTERM", () => bot.stop("SIGTERM"));
