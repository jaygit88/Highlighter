// Chelsea's next matches, from ESPN's public fixture list (all competitions).
const M = Modifier, P = ColorProvider, { Normal, SemiBold, Bold } = FontWeight, middle = Alignment.CenterVertically;
const TEAM = "363", FEED = "https://site.api.espn.com/apis/site/v2/sports/soccer/all/teams/363/schedule?fixture=true";
const K = { ground: P("#034694", "#02254F"), ink: P("#FFFFFF", "#FFFFFF"), soft: P("#D6E2F5", "#BCC9DE"), box: P("#02367A", "#0D3A73"), accent: P("#DBA111", "#E5B53A"), onAccent: P("#02254F", "#02254F"), track: P("#3A6DB5", "#2A5288"), seam: P("#034694", "#02254F") };
const LIVE = 150 * 60000;   // a match stays on show 2.5 h after kick-off

// SYSTEM, from parts.js
const edge = ctx => (ctx.width < 150 || ctx.height < 130 ? 16 : 20);
const say = (text, size, weight, color, m = M, more) => Text(String(text), m, { fontSize: size, fontWeight: weight, color, letterSpacing: 0, maxLines: 1, overflow: TextOverflow.Ellipsis, ...(more?.maxLines > 1 && size < 20 ? { lineHeight: size * 1.3 } : {}), ...more });
const heroSize = (value, room, most = 34) => [48, 34, 28].find(s => s <= most && [...String(value)].reduce((w, c) => w + (/[a-z .,:]/.test(c) ? 0.52 : c > '⹿' ? 1 : 0.6), 0) * s <= room * 0.92) ?? 20;
const fits = (room, pitch, ctx) => Math.max(1, Math.floor(room / (pitch * Math.min(ctx.fontScale, 1.2)) + (ctx.fontScale > 1 ? 0.15 : 0)));
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => { const d = new Date(now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1).getTime() + 1000, state: {} }; });
// A football: a white ball, a pentagon in the middle, 5 panels round the rim and the seams between them.
const SYMBOLS = { football: [[0, "M4 24a20 20 0 1 0 40 0a20 20 0 1 0-40 0"], [1, "M24 17L30.66 21.84L28.11 29.66L19.89 29.66L17.34 21.84ZM24 4.3L27.99 7.2L26.47 11.9L21.53 11.9L20.01 7.2ZM42.74 17.91L41.21 22.61L36.27 22.61L34.75 17.91L38.74 15.01ZM35.58 39.94L30.64 39.94L29.12 35.24L33.11 32.34L37.11 35.24ZM12.42 39.94L10.89 35.24L14.89 32.34L18.88 35.24L17.36 39.94ZM5.26 17.91L9.26 15.01L13.25 17.91L11.73 22.61L6.79 22.61ZM24.8 17.4L24.8 11.6L23.2 11.6L23.2 17.4ZM30.52 22.72L36.04 20.93L35.55 19.41L30.03 21.2ZM27.23 29.81L30.64 34.5L31.94 33.56L28.53 28.87ZM19.47 28.87L16.06 33.56L17.36 34.5L20.77 29.81ZM17.97 21.2L12.45 19.41L11.96 20.93L17.48 22.72Z"]] };
const symbol = (name, s, tones, modifier = M) => Canvas(modifier.size(s), { viewport: [48, 48] }, d => (SYMBOLS[name] ?? []).forEach(([t, p]) => d.drawPath({ path: Path(p), color: tones[t] })));
// DATES
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const daysUntil = (when, now, zone) => dayOf(when, zone) - dayOf(now, zone);

const ball = s => symbol("football", s, [K.ink, K.seam], M.semantics({ contentDescription: "Football" }));

widget = {
  initialState: { games: [], loaded: 0 },
  refreshMinutes: 360,
  async load(ctx) {
    const r = await fetch(FEED);
    if (!r.ok) throw new Error("Fixtures failed: " + r.status);
    const j = await r.json();
    if (!Array.isArray(j?.events)) throw new Error("No fixture list");
    ctx.state.games = j.events.map(e => {
      const c = e.competitions?.[0], us = c?.competitors?.find(x => x.id === TEAM), them = c?.competitors?.find(x => x.id !== TEAM);
      if (!us || !them || c?.status?.type?.state === "post") return null;
      const link = (e.links ?? []).find(l => l.rel?.includes("summary") && l.rel?.includes("desktop"))?.href;
      return { id: String(e.id), at: Date.parse(e.date), opp: them.team?.shortDisplayName || them.team?.displayName || "TBC", home: us.homeAway === "home", comp: e.league?.shortName || e.league?.name || "", tbc: e.timeValid === false, url: typeof link === "string" && link.startsWith("https://www.espn.com/") ? link : null };
    }).filter(g => g && !isNaN(g.at)).sort((a, b) => a.at - b.at).slice(0, 40);
    ctx.state.loaded = ctx.now;
  },
  timeline(ctx) {
    const ends = (ctx.state.games ?? []).map(g => g.at + LIVE).filter(t => t > ctx.now && t < ctx.now + 3 * DAY).slice(0, 4).map(at => ({ at: at + 1000, state: {} }));
    const old = ctx.state.loaded && ctx.state.loaded + 720 * 60000 + 60000 > ctx.now ? [{ at: ctx.state.loaded + 720 * 60000 + 60000, state: {} }] : [];
    return [...midnights(ctx.now), ...ends, ...old].sort((a, b) => a.at - b.at);
  },
  actions: { async refresh(ctx) { await widget.load(ctx); } },
  leftOut: { small: ["refresh"] },
  render(ctx) {
    const W = ctx.width, H = ctx.height, f = ctx.size, E = edge(ctx), zone = ctx.timeZone, loc = ctx.locale;
    const games = (ctx.state.games ?? []).filter(g => g.at > ctx.now - LIVE), next = games[0], rest = games.slice(1);
    const time = g => g.tbc ? "TBC" : formatOf(loc, { hour: "numeric", minute: "2-digit", hour12: ctx.units?.hours === 12, timeZone: zone }).format(g.at);
    const date = (g, o = { weekday: "short", day: "numeric", month: "short" }) => formatOf(loc, { timeZone: zone, ...o }).format(g.at);
    const when = g => { const n = daysUntil(g.at, ctx.now, zone); return g.at <= ctx.now ? "Playing now" : n === 0 ? "Today" : n === 1 ? "Tomorrow" : "In " + n + " days"; };
    const side = g => (g.home ? "Home" : "Away");
    const tally = {}; games.forEach(g => { tally[g.comp] = (tally[g.comp] ?? 0) + 1; });
    const main = Object.keys(tally).sort((a, b) => tally[b] - tally[a])[0];
    const cup = g => (g.comp && g.comp !== main ? " · " + g.comp : "");
    const stale = ctx.state.loaded && ctx.now - ctx.state.loaded > 2 * 360 * 60000 ? " · as of " + formatOf(loc, { weekday: "short", timeZone: zone }).format(ctx.state.loaded) : "";
    const empty = ctx.state.loaded ? "No fixtures yet" : "Loading fixtures";
    const refresh = IconButton(M.size(32), { onClick: action("refresh") }, Icon("arrowClockwise", M.size(20), { tint: K.soft, contentDescription: "Refresh" }));
    const root = content => MaterialTheme({ colorScheme: { primary: K.accent, onPrimary: K.onAccent } }, Surface({ color: K.ground, contentColor: K.ink }, content));
    const col = (m, gap, ...kids) => Column(m, { verticalArrangement: Arrangement.spacedBy(gap) }, ...kids);
    const dayN = g => daysUntil(g.at, ctx.now, zone), soon = games.filter(g => dayN(g) < 28);

    // Narrow sizes: every match is a card in one list, the next one first, with how soon.
    const oneLine = W - 2 * E >= 130, pitchC = 96;   // from 130 wide the date and the time share 1 line, and the competition gets one
    const card = k => (i, g) => col(M.fillMaxWidth().fillParentMaxHeight(1 / k).clickable(openUrl(g.url)), 4,
      say((g.home ? "vs " : "at ") + g.opp, 15, SemiBold, K.ink, M, { maxLines: 2 }),
      i === 0 ? say(when(g), 13, SemiBold, K.ink) : null,
      oneLine ? say(date(g, { day: "numeric", month: "short" }) + ", " + time(g), 13, Normal, K.soft) : say(date(g), 13, Normal, K.soft),
      oneLine ? say(g.comp, 13, Normal, K.soft) : say(time(g), 13, Normal, K.soft));
    const cards = (m, k) => games.length ? LazyColumn(m, itemsIndexed(games, { key: (i, g) => g.id }, card(k))) : col(m, 0, say(empty, 15, SemiBold, K.ink, M, { maxLines: 2 }));
    const narrowView = withRefresh => {
      const s = W >= 150 ? 40 : 28, k = fits(H - E - s - 8 - 8, pitchC, ctx);
      return root(col(M.fillMaxSize().padding({ top: withRefresh ? 12 : E }), 8,
        Row(M.fillMaxWidth().padding({ start: E, end: withRefresh ? 8 : E }), { verticalAlignment: middle, horizontalArrangement: Arrangement.spacedBy(8) }, ball(s), say("Chelsea", 15, SemiBold, K.ink, M.weight(1)), withRefresh ? refresh : null),
        cards(M.weight(1).fillMaxWidth().padding({ horizontal: E, bottom: 8 }), k)));
    };

    // Wide sizes: a date leaf (from 300 wide), the opponent, then day, time, home or away.
    const leaf = g => Column(M.width(44).background(K.box, RoundedCornerShape(10)).padding({ vertical: 4 }), { horizontalAlignment: Alignment.CenterHorizontally },
      say(date(g, { day: "numeric" }), 15, Bold, K.ink), say(date(g, { month: "short" }), 13, Normal, K.soft));
    const row = (k, leafy) => g => Row(M.fillMaxWidth().fillParentMaxHeight(1 / k).clickable(openUrl(g.url)), { verticalAlignment: middle, horizontalArrangement: Arrangement.spacedBy(10) },
      leafy ? leaf(g) : null,
      col(M.weight(1), 4, say(g.opp + cup(g), 15, SemiBold, K.ink, M, { maxLines: 2 }), say(leafy ? date(g, { weekday: "short" }) + " " + time(g) : date(g, { day: "numeric", month: "short" }) + ", " + time(g), 13, Normal, K.soft, M, { maxLines: 2 })),
      say(side(g), 13, g.home ? Bold : Normal, g.home ? K.ink : K.soft));
    const rows = (m, k, leafy) => rest.length ? LazyColumn(m, items(rest, { key: g => g.id }, row(k, leafy))) : col(m, 0, say(next ? "More dates soon" : "", 15, Normal, K.soft));

    // Large and high: the next 4 weeks as a track, a dot on each match day, home filled, away a ring.
    const trackW = W - 2 * E;
    const track = () => col(M.fillMaxWidth().padding({ horizontal: E, top: 16 }), 6,
      Box(M.fillMaxWidth().height(20).semantics({ contentDescription: soon.length + " matches in the next 4 weeks" }), { contentAlignment: Alignment.CenterStart },
        Box(M.fillMaxWidth().height(6).background(K.track, CircleShape)),
        ...soon.map(g => { const dot = M.absoluteOffset(Math.max(0, Math.min(trackW - 16, dayN(g) / 28 * trackW - 8)), 0).size(16);
          return Box(g.home ? dot.background(K.accent, CircleShape) : dot.background(K.ground, CircleShape).border(3, K.accent, CircleShape)); })),
      Row(M.fillMaxWidth(), say("Today", 13, Normal, K.soft, M.weight(1)), say("Next 4 weeks", 13, Normal, K.soft)));

    const label = (m, withRefresh) => Row(m.fillMaxWidth().padding({ start: E, end: withRefresh ? 8 : E, top: withRefresh ? 12 : 16 }), { verticalAlignment: middle },
      say("Chelsea", 15, SemiBold, K.ink, M.weight(1)), withRefresh ? refresh : null);

    if (f === "small") return narrowView(false);
    if (f === "tall") {
      const k = fits(H - 44 - 8 - 40 - 16, pitchC, ctx);
      return root(col(M.fillMaxSize(), 8, label(M, true),
        cards(M.weight(1).fillMaxWidth().padding({ horizontal: E }), k),
        Row(M.fillMaxWidth().padding({ start: E, end: E, bottom: 16 }), { verticalAlignment: middle, horizontalArrangement: Arrangement.spacedBy(8) },
          ball(40), say(soon.length + " in 4 weeks", 13, Normal, K.soft, M.weight(1), { maxLines: 2 }))));
    }
    if (H < 160) return root(Row(M.fillMaxSize().padding({ start: E, end: 8, vertical: 8 }), { verticalAlignment: middle, horizontalArrangement: Arrangement.spacedBy(12) },
      ball(56), col(M.weight(1).clickable(openUrl(next?.url ?? null)), 2, say("Chelsea · " + (next ? when(next) : "fixtures"), 13, Normal, K.soft, M, { maxLines: 2 }),
        say(next ? next.opp : empty, 20, Bold, K.ink, M, { maxLines: 2 }), next ? say(date(next) + ", " + time(next) + " · " + side(next), 13, Normal, K.soft, M, { maxLines: 2 }) : null), refresh));
    if (f === "wide") {
      if (W < 340 || H < 190) return narrowView(true);
      const lw = Math.round(W * 0.46), tw = lw - E - 8;
      return root(Row(M.fillMaxSize(),
        col(M.width(lw).fillMaxHeight().clickable(openUrl(next?.url ?? null)).padding({ start: E, top: E, bottom: 16, end: 8 }), 4,
          next ? say(next.opp, heroSize(next.opp, tw, 28), Bold, K.ink, M, { maxLines: 2 }) : say(empty, 20, Bold, K.ink, M, { maxLines: 2 }),
          Spacer(M.weight(1)),
          next ? Row(M.fillMaxWidth(), { verticalAlignment: Alignment.Bottom, horizontalArrangement: Arrangement.spacedBy(8) },
            col(M.weight(1), 4, say(when(next), 13, SemiBold, K.ink), say(date(next, { day: "numeric", month: "short" }), 13, Normal, K.soft), say(time(next), 13, Normal, K.soft), say(side(next), 13, Normal, K.soft)),
            ball(56)) : ball(56)),
        col(M.weight(1).fillMaxHeight().padding({ top: 12, end: 8, bottom: 16 }), 4,
          Row(M.fillMaxWidth(), { verticalAlignment: middle }, say("Chelsea" + stale, 15, SemiBold, K.ink, M.weight(1)), refresh),
          rows(M.weight(1).fillMaxWidth().padding({ end: 12 }), fits(H - 12 - 36 - 16, 52, ctx), false))));
    }
    // large
    const xl = H >= 480, headH = 18 + 34 * 1.2 + 17 * 2 + 8 + 12;
    const k = fits(H - 44 - headH - 16 - (xl ? 60 : 0) - 8, 52, ctx);
    return root(col(M.fillMaxSize(), 0, label(M, true),
      next ? Row(M.fillMaxWidth().clickable(openUrl(next.url)).padding({ horizontal: E, top: 4 }), { verticalAlignment: Alignment.Top, horizontalArrangement: Arrangement.spacedBy(12) },
        col(M.weight(1), 4, say(when(next) + stale, 15, Normal, K.soft, M, { maxLines: 2 }), say(next.opp, heroSize(next.opp, W - 2 * E - 68, 34), Bold, K.ink, M, { maxLines: 2 }),
          say(side(next) + " · " + date(next) + ", " + time(next) + cup(next), 15, Normal, K.soft, M, { maxLines: 2 })), ball(56))
        : Row(M.fillMaxWidth().padding({ horizontal: E }), { verticalAlignment: middle, horizontalArrangement: Arrangement.spacedBy(12) }, say(empty, 20, Bold, K.ink, M.weight(1), { maxLines: 2 }), ball(56)),
      xl ? track() : null, Spacer(M.height(16)),
      rows(M.weight(1).fillMaxWidth().padding({ horizontal: E, bottom: 8 }), k, true)));
  },
};
