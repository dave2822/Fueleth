/**
 * FuelETH i18n strings
 * Supported languages: en (English), am (Amharic)
 *
 * Usage: t(lang, 'key', { var: value })
 * Placeholders: {{varName}}
 */

const STRINGS = {
  en: {
    // ── Consent ────────────────────────────────────────────────────────────
    consent_title:
      "👋 *Welcome to FuelETH!*\n\n" +
      "Before you continue, here's what we collect and why:\n\n" +
      "📋 *Data we collect:*\n" +
      "• Your Telegram ID & first name — to send you alerts\n" +
      "• Your language preference — to reply in your language\n" +
      "• Your location (when you share it) — to find nearby stations\n" +
      "• Your fuel reports — to keep the community updated\n" +
      "• Your last active time — to improve the service\n\n" +
      "🔒 *What we never do:*\n" +
      "• We never sell your data\n" +
      "• We never store your full location history\n" +
      "• We never share your identity with third parties\n\n" +
      "By tapping *I Agree*, you consent to this data use.\n\n" +
      "_FuelETH is a free service by [InerNett Technology Solutions](https://inernett.com)_",
    btn_consent_agree:   "✅ I Agree & Continue",
    btn_consent_decline: "❌ No Thanks",
    consent_declined:
      "That's okay. You need to agree to use FuelETH.\n\n" +
      "Tap /start anytime you change your mind.",
    consent_already:
      "✅ You've already agreed. Continuing…",

    // ── Language ───────────────────────────────────────────────────────────
    choose_language: "🌐 Welcome! Please choose your language:\n\nእንኳን ወደ FuelETH! ቋንቋ ይምረጡ:",
    btn_english: "🇬🇧 English",
    btn_amharic: "🇪🇹 አማርኛ",
    language_set: "✅ Language set to English.",

    // ── Welcome ────────────────────────────────────────────────────────────
    welcome:
      "⛽ *Welcome to FuelETH, {{name}}!*\n\n" +
      "The fastest way to find fuel in Addis Ababa.\n\n" +
      "Real-time availability from verified stations and your fellow drivers 🤝\n\n" +
      "What would you like to do?\n\n" +
      "_Built by [InerNett Technology Solutions](https://inernett.com)_",
    main_menu_title: "⛽ *FuelETH — Main Menu*\n\nWhat would you like to do?",
    brand_footer: "_⚡ [InerNett Technology Solutions](https://inernett.com)_",

    // ── Main menu buttons ──────────────────────────────────────────────────
    btn_find_nearby: "📍 Find Fuel Near Me",
    btn_available_stations: "🟢 Available Now",
    btn_browse_stations: "🔍 Browse All Stations",
    btn_report: "📢 Report Fuel Status",
    btn_alerts: "🔔 Manage My Alerts",
    btn_how_it_works: "ℹ️ How It Works",
    btn_main_menu: "🏠 Main Menu",
    btn_cancel: "❌ Cancel",

    // ── Nearby ─────────────────────────────────────────────────────────────
    share_location_prompt:
      "📍 Share your location and I'll find the closest fuel stations with available stock.",
    btn_share_location: "📍 Share My Location",
    searching: "🔍 Searching for fuel nearby…",
    nearest_stations: "*📍 Nearest Fuel Stations:*",
    no_stations_nearby: "No stations found nearby. Try again later.",
    btn_report_status: "📢 Report Status",
    btn_alert_me: "🔔 Alert Me",
    btn_get_directions: "🗺 Get Directions",
    btn_browse_all: "📋 Browse All Stations",
    nearby_footer:
      "_Tap a station above to report or set an alert._\n\nWant to see all stations?",

    // ── Browse stations ────────────────────────────────────────────────────
    all_stations_title: "*⛽ All Stations*\n\nFilter by fuel type:",
    btn_filter_all: "All",
    btn_filter_petrol: "Petrol ⛽",
    btn_filter_diesel: "Diesel 🛢️",
    btn_filter_kerosene: "Kerosene 🔥",
    no_fuel_for_type: "No stations currently have {{fuel}} available.",

    // ── Available stations ─────────────────────────────────────────────────
    available_stations_title:
      "*🟢 Stations With Fuel Available*\n\n" +
      "Only stations that have fuel right now.\n\n" +
      "Filter by fuel type:",
    no_available_stations:
      "⚠️ No stations currently have *{{fuel}}* available.\n\n" +
      "_Set an alert to be notified when fuel comes back._",
    available_count: "_🟢 {{count}} station(s) with {{fuel}} available right now_",

    browse_showing: "_Showing {{from}}–{{to}} of {{total}} stations_",
    btn_load_more: "Load {{n}} more ↓",
    browse_end: "_That's all {{total}} stations._",
    no_location_hint: "_📍 Share your location first to see distances._",

    // ── Report flow ────────────────────────────────────────────────────────
    report_title: "*📢 Report Fuel Status*\n\nSelect the station you're at:",
    which_fuel: "*Which fuel are you reporting?*",
    fuel_availability_q: "*What's the {{fuel}} availability?*",
    how_long_queue: "*How long is the queue?*",
    add_note_prompt:
      "*Any extra info to add?*\n\n" +
      "_(e.g. \"Diesel tanker expected at 3pm\", \"Staff said petrol coming tomorrow\")_\n\n" +
      "Or skip:",
    btn_skip: "⏭ Skip",
    btn_available: "🟢 Available",
    btn_running_low: "🟡 Running Low",
    btn_out_of_stock: "🔴 Out of Stock",
    btn_no_queue: "🟢 No queue",
    btn_short_queue: "🟡 1–5 cars (~5 min)",
    btn_medium_queue: "🟠 6–15 cars (~20 min)",
    btn_long_queue: "🔴 16+ cars (~45 min+)",
    report_success:
      "✅ *Report submitted — thank you!*\n\n" +
      "📍 *{{station}}*\n" +
      "⛽ *{{fuel}}:* {{status}}\n" +
      "🚗 Queue: {{queue}}\n" +
      "{{note}}" +
      "\n_Your report helps drivers across Addis Ababa find fuel faster._",
    note_line: "📝 Note: {{note}}\n",
    btn_report_another: "📢 Report Another",
    rate_limited: "⏳ Please wait a moment before submitting another report.",
    note_too_long: "⚠️ Note is too long (max 200 characters). Please shorten it and try again.",
    cancelled: "Cancelled.",
    back_to_menu: "Back to main menu:",

    // ── Alerts ─────────────────────────────────────────────────────────────
    no_alerts:
      "*🔔 Your Alerts*\n\n" +
      "You have no active alerts.\n\n" +
      "_Browse stations and tap_ 🔔 _Alert Me_ _to get notified when fuel is back._",
    active_alerts_header: "*🔔 Your Active Alerts*\n\n",
    alert_entry: "⛽ *{{station}}* — {{fuel}}\n",
    btn_remove_alert: "❌ Remove: {{station}} ({{fuel}})",
    alert_set_fuel:
      "🔔 *Alert set!*\n\nYou'll be notified when *{{fuel}}* becomes available at *{{station}}*.",
    alert_set_all:
      "🔔 *Alert set!*\n\nYou'll be notified when any fuel becomes available at *{{station}}*.",
    alert_removed: "✅ Alert removed.",
    alert_me_title: "*🔔 Alert me when...*\n\nWhich fuel becomes available?",
    btn_all_fuels: "All Fuels",
    fuel_alert_msg:
      "🚨 *Fuel Alert!*\n\n" +
      "⛽ *{{fuel}}* is now *available* at *{{station}}*!\n\n" +
      "_This is a community report — verify before heading out._\n" +
      "_⚡ [InerNett](https://inernett.com)_",
    btn_stop_alert: "🔕 Stop Alert",
    btn_browse_stations_cta: "🔍 Browse Stations",

    // ── How it works ───────────────────────────────────────────────────────
    how_it_works:
      "*ℹ️ How FuelETH Works*\n\n" +
      "*For Drivers:*\n" +
      "1️⃣ Share your location or browse stations\n" +
      "2️⃣ Check real-time fuel availability\n" +
      "3️⃣ See estimated queue lengths\n" +
      "4️⃣ Set alerts when fuel comes back\n\n" +
      "*For the Community:*\n" +
      "📢 Report what you see at any station — it takes 30 seconds and helps thousands of drivers.\n\n" +
      "*Data Sources:*\n" +
      "✅ *Verified* — Direct updates from the fuel station\n" +
      "👥 *Community* — Reports from drivers on the ground\n\n" +
      "_FuelETH is free, built for Addis Ababa._\n" +
      "_⚡ [InerNett Technology Solutions](https://inernett.com)_",

    // ── Help ───────────────────────────────────────────────────────────────
    help_text:
      "*FuelETH Help* ⛽\n\n" +
      "*Commands:*\n" +
      "/start — Main menu\n" +
      "/nearby — Find fuel near your location\n" +
      "/available — Stations with fuel available now\n" +
      "/report — Report fuel status at a station\n" +
      "/alerts — Manage your fuel alerts\n" +
      "/stations — List all stations\n" +
      "/lang — Change language / ቋንቋ ቀይር\n" +
      "/help — This message\n\n" +
      "*Status Icons:*\n" +
      "🟢 Available — Fuel in stock\n" +
      "🟡 Running Low — Limited supply, go soon\n" +
      "🔴 Out of Stock — No fuel available\n" +
      "✅ Verified — Update from the station itself\n" +
      "👥 Community — Update from drivers like you\n\n" +
      "*Queue Estimates:*\n" +
      "🚗 No queue · Short (5 min) · Medium (20 min) · Long (45+ min)\n\n" +
      "_⚡ [InerNett Technology Solutions](https://inernett.com)_",

    // ── Cron nudge ─────────────────────────────────────────────────────────
    stale_nudge:
      "👋 *Quick help needed!*\n\n" +
      "We don't have fresh data for *{{station}}* in {{area}}.\n\n" +
      "If you're nearby, can you report the current fuel status? It takes 30 seconds 🙏",
    btn_report_now: "📢 Report Now",
    btn_not_now: "Not Now",

    // ── Station card ───────────────────────────────────────────────────────
    fuel_availability_header: "*Fuel Availability:*",
    updated_label: "🕐 Updated:",
    queue_label: "🚗 Queue:",
    station_area: "📌 {{area}}, Addis Ababa",
    fuel_unknown: "Unknown",

    // ── Status / queue labels ──────────────────────────────────────────────
    status_available: "🟢 Available",
    status_low: "🟡 Running Low",
    status_out: "🔴 Out of Stock",
    status_unknown: "⚪ Unknown",
    queue_none: "No queue",
    queue_short: "1–5 cars (~5 min)",
    queue_medium: "6–15 cars (~20 min)",
    queue_long: "16+ cars (~45 min+)",

    // ── Fuel type names ────────────────────────────────────────────────────
    fuel_petrol: "Petrol",
    fuel_diesel: "Diesel",
    fuel_kerosene: "Kerosene",

    // ── Persistent keyboard buttons ────────────────────────────────────────
    kb_nearby:    "📍 Find Nearby",
    kb_available: "🟢 Available Now",
    kb_report:    "📢 Report",
    kb_alerts:    "🔔 My Alerts",
    kb_stations:  "📋 All Stations",
    kb_language:  "🌐 Language",
    kb_help:      "❓ Help",

    // ── Distance ───────────────────────────────────────────────────────────
    distance_m: "{{dist}}m away",
    distance_km: "{{dist}}km away",

    // ── Report — too many stations ─────────────────────────────────────────
    report_showing_top: "_Showing top 20 stations. Use 📍 Find Fuel Near Me for closest first._",

    // ── Errors ─────────────────────────────────────────────────────────────
    error_generic: "Something went wrong. Please try again.",
    error_load_stations: "Could not load stations.",
    error_submit_report: "Error submitting report. Please try again.",
    error_load_alerts: "Could not load alerts.",
    error_save_alert: "Could not save alert.",
    error_remove_alert: "Could not remove alert.",
  },

  am: {
    // ── Consent ────────────────────────────────────────────────────────────
    consent_title:
      "👋 *እንኳን ወደ FuelETH!*\n\n" +
      "ከመቀጠልዎ በፊት፣ የምንሰበስበው መረጃ:\n\n" +
      "📋 *የምንሰበስበው:*\n" +
      "• Telegram ID እና ስምዎ — ማስጠንቀቂያ ለመላክ\n" +
      "• የቋንቋ ምርጫ — በቋንቋዎ ለመመለስ\n" +
      "• አካባቢዎ (ሲያጋሩ ብቻ) — ቅርብ ጣቢያዎችን ለማሳየት\n" +
      "• ሪፖርቶችዎ — ማህበረሰቡን ለማዘመን\n" +
      "• የመጨረሻ ንቁ ጊዜ — አገልግሎቱን ለማሻሻል\n\n" +
      "🔒 *የማናደርጋቸው:*\n" +
      "• መረጃዎን አንሸጥም\n" +
      "• ሙሉ የአካባቢ ታሪክ አናስቀምጥም\n" +
      "• ማንነትዎን ለሌሎች አናጋራም\n\n" +
      "*እስማማለሁ* ሲጫኑ ይህን ተቀብለዋል።\n\n" +
      "_FuelETH በ[InerNett Technology Solutions](https://inernett.com) የተሰራ ነፃ አገልግሎት ነው_",
    btn_consent_agree:   "✅ እስማማለሁ & እቀጥላለሁ",
    btn_consent_decline: "❌ አልፈልግም",
    consent_declined:
      "እሺ። FuelETHን ለመጠቀም መስማማት ያስፈልጋል።\n\n" +
      "ሀሳብዎ ሲቀየር /start ይጫኑ።",
    consent_already:
      "✅ አስቀድመው ተስማምተዋል። በመቀጠል ላይ…",

    // ── Language ───────────────────────────────────────────────────────────
    choose_language: "🌐 Welcome! Please choose your language:\n\nእንኳን ወደ FuelETH! ቋንቋ ይምረጡ:",
    btn_english: "🇬🇧 English",
    btn_amharic: "🇪🇹 አማርኛ",
    language_set: "✅ ቋንቋ ወደ አማርኛ ተቀይሯል።",

    // ── Welcome ────────────────────────────────────────────────────────────
    welcome:
      "⛽ *እንኳን ወደ FuelETH, {{name}}!*\n\n" +
      "በአዲስ አበባ ነዳጅ ለማግኘት ፈጣኑ መንገድ።\n\n" +
      "ከተረጋገጡ ጣቢያዎች እና ከሌሎች ሹፌሮች ቀጥታ መረጃ 🤝\n\n" +
      "ምን ማድረግ ይፈልጋሉ?\n\n" +
      "_በ[InerNett Technology Solutions](https://inernett.com) የተሰራ_",
    main_menu_title: "⛽ *FuelETH — ዋና ምናሌ*\n\nምን ማድረግ ይፈልጋሉ?",
    brand_footer: "_⚡ [InerNett Technology Solutions](https://inernett.com)_",

    // ── Main menu buttons ──────────────────────────────────────────────────
    btn_find_nearby: "📍 ነዳጅ በአቅራቢያዬ ፈልግ",
    btn_available_stations: "🟢 አሁን ያለ ነዳጅ",
    btn_browse_stations: "🔍 ሁሉንም ጣቢያዎች ዳስስ",
    btn_report: "📢 የነዳጅ ሁኔታ ሪፖርት አድርግ",
    btn_alerts: "🔔 ማስጠንቀቂያዎቼን አስተዳድር",
    btn_how_it_works: "ℹ️ እንዴት ይሰራል",
    btn_main_menu: "🏠 ዋና ምናሌ",
    btn_cancel: "❌ ሰርዝ",

    // ── Nearby ─────────────────────────────────────────────────────────────
    share_location_prompt:
      "📍 አካባቢዎን ያጋሩ፤ ነዳጅ ያላቸውን ቅርብ ጣቢያዎች ላሳይዎ።",
    btn_share_location: "📍 አካባቢዬን አጋራ",
    searching: "🔍 ነዳጅ በአቅራቢያ እየፈለጉ…",
    nearest_stations: "*📍 ቅርብ የነዳጅ ጣቢያዎች:*",
    no_stations_nearby: "በአቅራቢያ ጣቢያ አልተገኘም። ቆይተው እንደገና ይሞክሩ።",
    btn_report_status: "📢 ሁኔታ ሪፖርት አድርግ",
    btn_alert_me: "🔔 አሳውቀኝ",
    btn_get_directions: "🗺 አቅጣጫ ያግኙ",
    btn_browse_all: "📋 ሁሉንም ጣቢያዎች ዳስስ",
    nearby_footer:
      "_ከላይ ያለን ጣቢያ ጫን ሪፖርት ለማድረግ ወይም ማስጠንቀቂያ ለማዘጋጀት።_\n\nሁሉንም ጣቢያዎች ማየት ይፈልጋሉ?",

    // ── Browse stations ────────────────────────────────────────────────────
    all_stations_title: "*⛽ ሁሉም ጣቢያዎች*\n\nበነዳጅ አይነት ይፈልጉ:",
    btn_filter_all: "ሁሉም",
    btn_filter_petrol: "ቤንዚን ⛽",
    btn_filter_diesel: "ዲዝል 🛢️",
    btn_filter_kerosene: "ኬሮሲን 🔥",
    no_fuel_for_type: "አሁን {{fuel}} ያለው ጣቢያ አልተገኘም።",

    // ── Available stations ─────────────────────────────────────────────────
    available_stations_title:
      "*🟢 ነዳጅ ያላቸው ጣቢያዎች*\n\n" +
      "አሁን ነዳጅ ያላቸው ጣቢያዎች ብቻ።\n\n" +
      "በነዳጅ አይነት ይፈልጉ:",
    no_available_stations:
      "⚠️ አሁን *{{fuel}}* ያለው ጣቢያ አልተገኘም።\n\n" +
      "_ነዳጅ ሲገኝ ለማወቅ ማስጠንቀቂያ ያዘጋጁ።_",
    available_count: "_🟢 {{count}} ጣቢያ(ዎች) አሁን {{fuel}} አላቸው_",

    browse_showing: "_{{from}}–{{to}} ከ{{total}} ጣቢያዎች_",
    btn_load_more: "{{n}} ተጨማሪ ጣቢያ ↓",
    browse_end: "_ሁሉም {{total}} ጣቢያዎች ታይተዋል።_",
    no_location_hint: "_📍 ርቀት ለማየት አካባቢዎን ያጋሩ።_",

    // ── Report flow ────────────────────────────────────────────────────────
    report_title: "*📢 የነዳጅ ሁኔታ ሪፖርት*\n\nያሉበትን ጣቢያ ይምረጡ:",
    which_fuel: "*ምን ነዳጅ ሪፖርት ያደርጋሉ?*",
    fuel_availability_q: "*የ{{fuel}} ሁኔታ ምን ይመስላል?*",
    how_long_queue: "*ወረፋው ምን ያህል ነው?*",
    add_note_prompt:
      "*ማስጨመር የሚፈልጉት መረጃ አለ?*\n\n" +
      "_(ለምሳሌ፡ \"ዲዝል ታንከር ከ3 ሰዓት ይጠበቃል\")_\n\n" +
      "ወይም ዝለሉ:",
    btn_skip: "⏭ ዝለል",
    btn_available: "🟢 አለ",
    btn_running_low: "🟡 እያለቀ ነው",
    btn_out_of_stock: "🔴 አልቋል",
    btn_no_queue: "🟢 ወረፋ የለም",
    btn_short_queue: "🟡 1–5 መኪናዎች (~5 ደቂቃ)",
    btn_medium_queue: "🟠 6–15 መኪናዎች (~20 ደቂቃ)",
    btn_long_queue: "🔴 16+ መኪናዎች (~45 ደቂቃ+)",
    report_success:
      "✅ *ሪፖርቱ ተልኳል — አመሰግናለሁ!*\n\n" +
      "📍 *{{station}}*\n" +
      "⛽ *{{fuel}}:* {{status}}\n" +
      "🚗 ወረፋ: {{queue}}\n" +
      "{{note}}" +
      "\n_ሪፖርቶዎ በአዲስ አበባ ሹፌሮች ነዳጅ እንዲያገኙ ይረዳቸዋል።_",
    note_line: "📝 ማስታወሻ: {{note}}\n",
    btn_report_another: "📢 ሌላ ሪፖርት አድርግ",
    rate_limited: "⏳ ሌላ ሪፖርት ከመላክዎ በፊት ትንሽ ይጠብቁ።",
    note_too_long: "⚠️ ማስታወሻው ረጅም ነው (ከፍተኛ 200 ፊደላት)። ያሳጥሩት።",
    cancelled: "ተሰርዟል።",
    back_to_menu: "ወደ ዋና ምናሌ ተመለሱ:",

    // ── Alerts ─────────────────────────────────────────────────────────────
    no_alerts:
      "*🔔 ማስጠንቀቂያዎችዎ*\n\n" +
      "ምንም ንቁ ማስጠንቀቂያ የለዎትም።\n\n" +
      "_ጣቢያዎችን ዳስሰው_ 🔔 _አሳውቀኝ_ _ይጫኑ ነዳጅ ሲገኝ ለማወቅ።_",
    active_alerts_header: "*🔔 ንቁ ማስጠንቀቂያዎችዎ*\n\n",
    alert_entry: "⛽ *{{station}}* — {{fuel}}\n",
    btn_remove_alert: "❌ አስወግድ: {{station}} ({{fuel}})",
    alert_set_fuel:
      "🔔 *ማስጠንቀቂያ ተዘጋጀ!*\n\n*{{fuel}}* በ*{{station}}* ሲገኝ ይነገርዎታል።",
    alert_set_all:
      "🔔 *ማስጠንቀቂያ ተዘጋጀ!*\n\nማንኛውም ነዳጅ በ*{{station}}* ሲገኝ ይነገርዎታል።",
    alert_removed: "✅ ማስጠንቀቂያ ተወግዷል።",
    alert_me_title: "*🔔 መቼ ያሳውቀኝ...*\n\nየትኛው ነዳጅ ሲገኝ?",
    btn_all_fuels: "ሁሉም ነዳጆች",
    fuel_alert_msg:
      "🚨 *የነዳጅ ማስጠንቀቂያ!*\n\n" +
      "⛽ *{{fuel}}* አሁን በ*{{station}}* *አለ*!\n\n" +
      "_ይህ የማህበረሰብ ሪፖርት ነው — ከመሄድዎ በፊት ያረጋግጡ።_\n" +
      "_⚡ [InerNett](https://inernett.com)_",
    btn_stop_alert: "🔕 ማስጠንቀቂያ አቁም",
    btn_browse_stations_cta: "🔍 ጣቢያዎችን ዳስስ",

    // ── How it works ───────────────────────────────────────────────────────
    how_it_works:
      "*ℹ️ FuelETH እንዴት ይሰራል*\n\n" +
      "*ለሹፌሮች:*\n" +
      "1️⃣ አካባቢዎን ያጋሩ ወይም ጣቢያዎችን ዳስሱ\n" +
      "2️⃣ ቀጥታ የነዳጅ ሁኔታ ይፈትሹ\n" +
      "3️⃣ የወረፋ ቆይታ ያዩ\n" +
      "4️⃣ ነዳጅ ሲመጣ ማስጠንቀቂያ ያዘጋጁ\n\n" +
      "*ለማህበረሰቡ:*\n" +
      "📢 ያዩትን ሪፖርት ያድርጉ — 30 ሰከንድ ብቻ ሲፈጅ ብዙ ሹፌሮችን ይረዳሉ።\n\n" +
      "*የመረጃ ምንጮች:*\n" +
      "✅ *የተረጋገጠ* — ከጣቢያው ቀጥታ\n" +
      "👥 *ማህበረሰብ* — ከሹፌሮች\n\n" +
      "_FuelETH ነፃ ነው።_\n" +
      "_⚡ [InerNett Technology Solutions](https://inernett.com)_",

    // ── Help ───────────────────────────────────────────────────────────────
    help_text:
      "*FuelETH እርዳታ* ⛽\n\n" +
      "*ትዕዛዞች:*\n" +
      "/start — ዋና ምናሌ\n" +
      "/nearby — ቅርብ ነዳጅ ፈልግ\n" +
      "/available — አሁን ነዳጅ ያላቸው ጣቢያዎች\n" +
      "/report — ሪፖርት አድርግ\n" +
      "/alerts — ማስጠንቀቂያ አስተዳድር\n" +
      "/stations — ሁሉም ጣቢያዎች\n" +
      "/lang — ቋንቋ ቀይር / Change language\n" +
      "/help — ይህ መልዕክት\n\n" +
      "*የሁኔታ አዶዎች:*\n" +
      "🟢 አለ — ነዳጅ አለ\n" +
      "🟡 እያለቀ ነው — ትንሽ ቀርቷል\n" +
      "🔴 አልቋል — ነዳጅ የለም\n" +
      "✅ የተረጋገጠ — ከጣቢያው\n" +
      "👥 ማህበረሰብ — ከሹፌሮች\n\n" +
      "*የወረፋ ግምት:*\n" +
      "🚗 ወረፋ የለም · አጭር (5 ደቂቃ) · መካከለኛ (20 ደቂቃ) · ረጅም (45+ ደቂቃ)\n\n" +
      "_⚡ [InerNett Technology Solutions](https://inernett.com)_",

    // ── Cron nudge ─────────────────────────────────────────────────────────
    stale_nudge:
      "👋 *ትንሽ እርዳታ ይፈልጋል!*\n\n" +
      "ለ*{{station}}* ({{area}}) ትኩስ መረጃ የለንም።\n\n" +
      "ከቅርብ ካሉ ነዳጅ ሁኔታውን ሪፖርት ማድረግ ይችላሉ? 30 ሰከንድ ብቻ ነው 🙏",
    btn_report_now: "📢 አሁን ሪፖርት አድርግ",
    btn_not_now: "አሁን አይሆንም",

    // ── Station card ───────────────────────────────────────────────────────
    fuel_availability_header: "*የነዳጅ ሁኔታ:*",
    updated_label: "🕐 ዝማኔ:",
    queue_label: "🚗 ወረፋ:",
    station_area: "📌 {{area}}, አዲስ አበባ",
    fuel_unknown: "አይታወቅም",

    // ── Status / queue labels ──────────────────────────────────────────────
    status_available: "🟢 አለ",
    status_low: "🟡 እያለቀ ነው",
    status_out: "🔴 አልቋል",
    status_unknown: "⚪ አይታወቅም",
    queue_none: "ወረፋ የለም",
    queue_short: "1–5 መኪናዎች (~5 ደቂቃ)",
    queue_medium: "6–15 መኪናዎች (~20 ደቂቃ)",
    queue_long: "16+ መኪናዎች (~45 ደቂቃ+)",

    // ── Fuel type names ────────────────────────────────────────────────────
    fuel_petrol: "ቤንዚን",
    fuel_diesel: "ዲዝል",
    fuel_kerosene: "ኬሮሲን",

    // ── Persistent keyboard buttons ────────────────────────────────────────
    kb_nearby:    "📍 ቅርብ ጣቢያ",
    kb_available: "🟢 አሁን ያለ",
    kb_report:    "📢 ሪፖርት",
    kb_alerts:    "🔔 ማስጠንቀቂያዎቼ",
    kb_stations:  "📋 ሁሉም ጣቢያዎች",
    kb_language:  "🌐 ቋንቋ",
    kb_help:      "❓ እርዳታ",

    // ── Distance ───────────────────────────────────────────────────────────
    distance_m: "{{dist}}ሜ ርቀት",
    distance_km: "{{dist}}ኪሜ ርቀት",

    // ── Report — too many stations ─────────────────────────────────────────
    report_showing_top: "_ከ20 ጣቢያዎች ውስጥ ቀዳሚዎቹ። ቅርቡን ለማግኘት 📍 ነዳጅ በአቅራቢያዬ ፈልግ ይጠቀሙ።_",

    // ── Errors ─────────────────────────────────────────────────────────────
    error_generic: "ችግር ተፈጥሯል። እባክዎ እንደገና ይሞክሩ።",
    error_load_stations: "ጣቢያዎቹን ማምጣት አልተቻለም።",
    error_submit_report: "ሪፖርቱን መላክ አልተቻለም። እባክዎ እንደገና ይሞክሩ።",
    error_load_alerts: "ማስጠንቀቂያዎቹን ማምጣት አልተቻለም።",
    error_save_alert: "ማስጠንቀቂያ መጠበቅ አልተቻለም።",
    error_remove_alert: "ማስጠንቀቂያ ማስወገድ አልተቻለም።",
  },
};

/**
 * Translate a key for the given language, interpolating {{var}} placeholders.
 * Falls back to English if the key is missing in the chosen language.
 *
 * @param {string} lang - 'en' | 'am'
 * @param {string} key  - string key from STRINGS
 * @param {Object} vars - placeholder values e.g. { name: 'Dawit' }
 * @returns {string}
 */
function t(lang, key, vars = {}) {
  const langStrings = STRINGS[lang] || STRINGS.en;
  let str = langStrings[key] !== undefined ? langStrings[key] : (STRINGS.en[key] || key);
  for (const [k, v] of Object.entries(vars)) {
    str = str.replace(new RegExp(`\\{\\{${k}\\}\\}`, "g"), String(v));
  }
  return str;
}

module.exports = { t };
