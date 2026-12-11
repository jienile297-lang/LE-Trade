import { createRequire as __leCreateRequire } from 'node:module'; const require = __leCreateRequire(import.meta.url);

// src/domain/data.ts
import { readFileSync } from "node:fs";
import { join as join2 } from "node:path";

// src/paths.ts
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
var BUNDLED = true;
var here = dirname(fileURLToPath(import.meta.url));
var DATA_DIR = join(here, "data");
var WEB_DIR = BUNDLED ? join(here, "web") : join(here, "..", "..", "web");
var CDN_CACHE = process.env.LE_CDN_CACHE ?? (BUNDLED ? join(here, "cdn-cache") : join(here, "..", "cdn-cache"));
var DB_FILE = process.env.LE_DB ?? (BUNDLED ? join(here, "le-trade.db") : join(here, "..", "le-trade.db"));

// src/domain/data.ts
var dataDir = DATA_DIR;
var load = (file4) => JSON.parse(readFileSync(join2(dataDir, file4), "utf8"));
var valuation = load("valuation.json");
var phaseTable = scaled(load("phases.json"));
function scaled(t) {
  const raw = Number(process.env.LE_STOCK_SCALE ?? "");
  const k = Number.isFinite(raw) && raw > 0 ? Math.min(10, Math.max(1, raw)) : 1;
  if (k !== 1) for (const p of t.phases) {
    p.stockSize = Math.round(p.stockSize * k);
    p.restockPerMinute *= k;
    p.uniqueCopies *= k;
  }
  return t;
}
var selling = tuned(load("selling.json"));
function envInt(name, min, max) {
  const raw = process.env[name];
  if (raw === void 0 || raw.trim() === "") return void 0;
  const n = Math.round(Number(raw));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : void 0;
}
function tuned(t) {
  const tick = envInt("LE_TICK_SECONDS", 1, 60);
  if (tick !== void 0) t.tickSeconds = tick;
  const revalue = envInt("LE_REVALUE_MINUTES", 0, 240);
  if (revalue !== void 0 && t.living) t.living.revalueMinutes = revalue;
  return t;
}
var currencyTable = load("currencies.json");
var generation = load("generation.json");
var supply = load("supply.json");
var buyerTable = load("buyers.json");
var sellerTable = load("sellers.json");
var feedbackTable = load("feedback.json");
var specialsTable = load("specials.json");
for (const [env, t] of [["LE_ALTART_ONE_IN", specialsTable.altArt], ["LE_REFLECTED_ONE_IN", specialsTable.reflected], ["LE_BUGGED_ONE_IN", specialsTable.bugged]]) {
  const n = envInt(env, 0, 1e8);
  if (n !== void 0) t.chance = n > 0 ? 1 / n : 0;
}
var listWeight = (base) => specialsTable.premiumBases[base]?.listWeight ?? 1;
var loadData = load;

// src/domain/demand.ts
function normalCdf(z) {
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const erf = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z / 2);
  return z >= 0 ? (1 + erf) / 2 : (1 - erf) / 2;
}

// src/domain/ninja.ts
import { existsSync, readFileSync as readFileSync2 } from "node:fs";
import { join as join3 } from "node:path";
var file = join3(DATA_DIR, "ninja", "allflame.json");
var ninja = existsSync(file) ? JSON.parse(readFileSync2(file, "utf8")) : null;
var clampDay = (day) => Math.max(0, Math.min(day, (ninja?.days ?? 1) - 1));
function seriesAt(series, day) {
  if (!series) return null;
  const d = clampDay(day), lo = Math.floor(d);
  let a = -1, b = -1;
  for (let i = lo; i >= 0; i--) if (series[i] != null) {
    a = i;
    break;
  }
  for (let i = d > lo ? lo + 1 : lo; i < series.length; i++) if (series[i] != null) {
    b = i;
    break;
  }
  if (a < 0) return b < 0 ? null : series[b];
  if (b < 0 || b === a || d <= a) return series[a];
  const va = series[a], vb = series[b];
  const t = (d - a) / (b - a);
  return va > 0 && vb > 0 ? Math.exp(Math.log(va) + (Math.log(vb) - Math.log(va)) * t) : va + (vb - va) * t;
}
function expand(points, days) {
  const out = Array(days).fill(null);
  for (let i = 0; i < points.length; i += 2) out.fill(points[i + 1], points[i]);
  return out;
}
function smoothBaseSeries(series, radius = 4) {
  const known = series.filter((v) => v != null && v > 0).sort((a, b) => a - b);
  if (known.length < 3) return series;
  const floor = known[Math.floor(known.length / 2)] * 0.02;
  const clean = series.map((v) => v == null || v < floor ? null : v);
  return clean.map((v, i) => {
    if (v == null) return null;
    const w = [];
    for (let j = Math.max(0, i - radius); j <= Math.min(clean.length - 1, i + radius); j++) if (clean[j] != null) w.push(clean[j]);
    w.sort((a, b) => a - b);
    return w.length % 2 ? w[(w.length - 1) / 2] : (w[w.length / 2 - 1] + w[w.length / 2]) / 2;
  });
}
function repairCurrency(currency) {
  const exchange = file.replace(/\.json$/, "-exchange.json");
  if (!existsSync(exchange)) return;
  const items = Object.values(JSON.parse(readFileSync2(exchange, "utf8")).items);
  const ref = (name) => items.find((i) => i.name === name)?.price;
  const shard = ref("Mirror Shard"), divine = ref("Divine Orb");
  if (shard && currency.mirror) currency.mirror = currency.mirror.map((v, i) => shard[i] != null && shard[i] > 0 ? shard[i] * 20 : v);
  if (divine && currency.divine) currency.divine = currency.divine.map((v, i) => {
    const r = divine[i];
    return v != null && r != null && r > 0 && (v / r > 1.5 || r / v > 1.5) ? r : v;
  });
}
if (ninja) {
  repairCurrency(ninja.currency);
  for (const g of ninja.gems ?? []) g.prices = expand(g.prices, ninja.days);
  for (const b of ninja.bases ?? []) {
    b.low = smoothBaseSeries(expand(b.low, ninja.days));
    b.high = smoothBaseSeries(expand(b.high, ninja.days)).map((v, i) => v != null && b.low[i] != null ? Math.max(v, b.low[i]) : v);
  }
}
var byKey = new Map((ninja?.uniques ?? []).map((u2) => [`${u2.name}|${u2.base}|${u2.variant}`, u2]));
var uniqueKey = (name, base, variant = "") => `${name}|${base}|${variant}`;
var findUnique = (name, base, variant = "") => byKey.get(uniqueKey(name, base, variant));
function uniquesAt(day) {
  const out = [];
  for (const u2 of ninja?.uniques ?? []) {
    const p = seriesAt(u2.prices, day);
    if (p != null && p >= 1) out.push({ u: u2, price: p });
  }
  return out;
}
var byName = /* @__PURE__ */ new Map();
for (const u2 of ninja?.uniques ?? []) {
  if (!byName.has(u2.name)) byName.set(u2.name, []);
  byName.get(u2.name).push(u2);
}
var ALIAS = { es: "energy shield", ursa: "bleeding", rhoa: "maim", snake: "poison" };
var STOP = /* @__PURE__ */ new Set(["no", "and", "of", "the", "a", "to", "with"]);
function variantScore(label, text) {
  const parts = label.toLowerCase().split(/[\/,]/).map((p) => p.trim()).filter(Boolean);
  let score = 0;
  for (const p of parts) {
    const count = /^(\d+) (\w+?)s?$/.exec(p);
    if (count) {
      if (new RegExp(`\\b${count[1]}\\b[^.]*${count[2]}`).test(text)) score += 2;
      else return -1;
      continue;
    }
    const words = (ALIAS[p] ?? p).split(/\s+/).filter((w) => !STOP.has(w)).map((w) => w.replace(/s$/, ""));
    const hit = words.filter((w) => text.includes(w)).length;
    if (!hit) return -1;
    score += hit / words.length;
  }
  return score;
}
function matchVariant(list, lines) {
  const text = lines.join(" | ").toLowerCase();
  let best = null, bestScore = 0;
  for (const u2 of list) if (u2.variant) {
    const s = variantScore(u2.variant, text);
    if (s > bestScore) {
      best = u2;
      bestScore = s;
    }
  }
  return best;
}
function smoothedAt(series, day, radius = 2) {
  if (!series) return null;
  const vals = [];
  for (let d = day - radius; d <= day; d++) {
    if (d < 0 || d >= series.length) continue;
    const v = series[d];
    if (v != null) vals.push(v);
  }
  if (!vals.length) return seriesAt(series, day);
  vals.sort((a, b) => a - b);
  const m = vals.length >> 1;
  return vals.length % 2 ? vals[m] : (vals[m - 1] + vals[m]) / 2;
}
function uniquePriceAt(name, base, day, lines = [], radius = 0) {
  const at2 = (series) => radius > 0 ? smoothedAt(series, day, radius) : seriesAt(series, day);
  const list = byName.get(name);
  if (!list) return null;
  const matched = lines.length ? matchVariant(list, lines) : null;
  if (matched) {
    const p = at2(matched.prices);
    if (p != null) return p;
  }
  const exact = list.find((u2) => u2.base === base && !u2.variant) ?? list.find((u2) => !u2.variant);
  if (exact) {
    const p = at2(exact.prices);
    if (p != null) return p;
  }
  const prices = list.map((u2) => at2(u2.prices)).filter((p) => p != null);
  return prices.length ? Math.min(...prices) : null;
}
var clusterKey = (theme, base, passives) => `${theme.replace(/Global /g, "")}|${base}|${passives}`;
var clusterByKey = new Map((ninja?.clusters ?? []).map((c) => [clusterKey(c.theme, c.base, c.passives), c]));
function clusterBasePriceAt(themeLine, base, passives, day) {
  const theme = themeLine.replace("Added Small Passive Skills grant: ", "");
  return seriesAt(clusterByKey.get(clusterKey(theme, base, passives))?.prices, day);
}
var gemsByName = /* @__PURE__ */ new Map();
for (const g of ninja?.gems ?? []) {
  if (!gemsByName.has(g.name)) gemsByName.set(g.name, []);
  gemsByName.get(g.name).push(g);
}
var gemVariants = (name) => gemsByName.get(name) ?? [];
var baseByKey = new Map((ninja?.bases ?? []).map((b) => [`${b.base}|${b.influence.split("/").sort().join("/")}`, b]));
function basePriceAt(base, influences, ilvl, day) {
  if (ilvl < 82) return null;
  const inf = influences.map((i) => i[0].toUpperCase() + i.slice(1)).sort().join("/");
  const b = baseByKey.get(`${base}|${inf}`);
  const lo = seriesAt(b?.low, day), hi = seriesAt(b?.high, day);
  if (lo == null || hi == null) return null;
  return capBase(base, influences.length > 0, lo + (hi - lo) * Math.min(1, (ilvl - 82) / 4), day);
}
function capBase(base, influenced, chaos, day) {
  const caps = valuation.baseCaps;
  if (!caps) return chaos;
  const div = seriesAt(ninja?.currency.divine, day) ?? 199;
  const capDiv = influenced || caps.premium.includes(base) ? caps.specialDiv : caps.plainDiv;
  return Math.min(chaos, capDiv * div);
}
var forbiddenByKey = new Map((ninja?.forbidden ?? []).map((f) => [`${f.jewel}|${f.notable}`, f]));
var forbiddenPriceAt = (jewel, notable, day) => seriesAt(forbiddenByKey.get(`${jewel}|${notable}`)?.prices, day);
var forbiddenNotables = (jewel) => (ninja?.forbidden ?? []).filter((f) => f.jewel === jewel).map((f) => f.notable);

// src/domain/league.ts
function normalOf(seed, key) {
  let h = 2166136261 ^ seed;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const next = () => {
    h = h + 1831565813 | 0;
    let t = Math.imul(h ^ h >>> 15, h | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  const u2 = 1 - next(), v = next();
  return Math.sqrt(-2 * Math.log(u2)) * Math.cos(2 * Math.PI * v);
}
function curvePlayers(day) {
  const pts = supply.playerCurve;
  if (day <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (day <= pts[i][0]) {
    const [d0, p0] = pts[i - 1], [d1, p1] = pts[i];
    return p0 + (p1 - p0) * (day - d0) / (d1 - d0);
  }
  return pts[pts.length - 1][1];
}
function launchPremium(day, end = supply.launch.days) {
  const e = Math.min(end, supply.launch.days);
  return day >= e || e <= 0 ? 1 : 1 + (supply.launch.premium - 1) * (1 - Math.max(0, day) / e) ** 2;
}
var firstSeen = /* @__PURE__ */ new Map();
for (const u2 of ninja?.uniques ?? []) {
  const d = u2.prices.findIndex((p) => p != null);
  if (d >= 0 && d < (firstSeen.get(u2.name) ?? Infinity)) firstSeen.set(u2.name, d);
}
var League = class {
  constructor(seed) {
    this.seed = seed;
    const [lo, hi] = supply.roll.retention;
    this.retention = lo + (hi - lo) * normalCdf(normalOf(seed, "retention"));
  }
  seed;
  /** > 1: players leave faster than in Allflame; < 1: the league holds them better. */
  retention;
  /** Players relative to launch week at a league day. */
  players(day) {
    const p = curvePlayers(day);
    return p >= 1 ? p : Math.pow(p, this.retention);
  }
  /** Endgame player-days up to a league day (0 during the campaign). */
  endgameDays(day) {
    const hit = this.endgame.get(day);
    if (hit !== void 0) return hit;
    let sum2 = 0;
    for (let t = supply.campaignDays; t < day; t += 0.25) sum2 += this.players(t) * Math.min(0.25, day - t);
    this.endgame.set(day, sum2);
    return sum2;
  }
  endgame = /* @__PURE__ */ new Map();
  available = /* @__PURE__ */ new Map();
  /** Meta: price factor of a unique / gem (by name) this league. */
  priceFactor(name) {
    return Math.exp(supply.roll.priceSigma * normalOf(this.seed, "price|" + name));
  }
  /** Luck: how many of a unique / gem were found compared with Allflame. */
  supplyFactor(name) {
    return Math.exp(supply.roll.supplySigma * normalOf(this.seed, "supply|" + name));
  }
  /** Meta: price level of rares of a category (top-level, e.g. "armour") this league. */
  categoryFactor(category) {
    return Math.exp(supply.roll.categorySigma * normalOf(this.seed, "cat|" + (category ?? "").split(".")[0]));
  }
  /** League day an item (poe.ninja first listing) shows up this league. */
  firstDay(name, ninjaDay) {
    return ninjaDay * Math.exp(supply.roll.firstSeenSigma * normalOf(this.seed, "first|" + name));
  }
  /** Chance a unique has turned up by this league day: the drop model, at least launch.uniqueFloor from day 0 (a lively
   *  market from the first hour; launchPremium makes the early ones dear). 0 if poe.ninja never listed it. */
  uniqueAvailability(name, weight, day) {
    const key = `${name}|${day}`;
    let a = this.available.get(key);
    if (a === void 0) {
      const seen = firstSeen.get(name);
      const dropped = seen === void 0 || day < this.firstDay(name, seen) ? 0 : 1 - Math.exp(-this.endgameDays(day) * (weight ?? 0.01) * this.supplyFactor(name) / supply.uniqueRefWeight);
      a = seen === void 0 ? 0 : Math.max(dropped, supply.launch.uniqueFloor);
      this.available.set(key, a);
    }
    return a;
  }
  /** Price factor of a unique on sale before poe.ninja first listed it this league: launchPremium up to that day. */
  uniquePremium(name, day) {
    const seen = firstSeen.get(name);
    return seen === void 0 ? 1 : launchPremium(day, this.firstDay(name, seen));
  }
  /** Price factor of a gem variant poe.ninja first listed on `ninjaDay` (every variant is on sale from day 0). */
  gemPremium(name, variant, ninjaDay, day) {
    return launchPremium(day, this.firstDay(`${name}|${variant}`, ninjaDay));
  }
};
var current = new League(1);
var league = () => current;
function setLeague(l) {
  current = l;
}

// src/domain/gems.ts
import { randomUUID } from "node:crypto";
import { existsSync as existsSync2, readFileSync as readFileSync3 } from "node:fs";
import { join as join4 } from "node:path";
var file2 = join4(DATA_DIR, "items", "gems.json");
var catalogGems = existsSync2(file2) ? JSON.parse(readFileSync3(file2, "utf8")) : [];
var gemByName = new Map(catalogGems.map((g) => [g.name, g]));
var gemCategory = (g) => g.support ? g.awakened ? "gem.supportgemplus" : "gem.supportgem" : "gem.activegem";
var gemVariantOf = (level, quality, corrupted) => `${level}${quality ? `/${quality}` : ""}${corrupted ? "c" : ""}`;
var attrReq = (level, pct) => pct ? Math.floor((5 + 2.25 * Math.max(0, level - 3)) * pct / 100) : 0;
function gemXpRange(g, level) {
  const xp = g?.xp;
  if (!xp || level < 1 || level >= xp.length) return null;
  return { from: xp[level - 1], to: xp[level] };
}
function rollXp(rng, g, level) {
  const r = gemXpRange(g, level);
  if (!r) return void 0;
  if (level === 1 && rng.next() < 0.6) return 0;
  return Math.round(r.from + (r.to - r.from) * rng.next());
}
function gemItem(g, level, quality, corrupted, xp) {
  const lv = g.req[Math.min(level, g.req.length) - 1] ?? g.req.filter((x) => x != null).pop() ?? 1;
  return {
    id: randomUUID(),
    name: g.name,
    baseType: g.name,
    slot: "gem",
    rarity: "gem",
    category: gemCategory(g),
    ilvl: 0,
    w: 1,
    h: 1,
    meta: false,
    icon: g.icon,
    quality,
    ...corrupted ? { corrupted: true } : {},
    gem: { level, support: g.support, transfigured: g.transfigured, variant: gemVariantOf(level, quality, corrupted), ...xp != null ? { xp } : {} },
    req: { level: lv, str: attrReq(lv, g.attr.str), dex: attrReq(lv, g.attr.dex), int: attrReq(lv, g.attr.int) }
  };
}
var optionCache = /* @__PURE__ */ new Map();
function generateGem(rng, phase) {
  const L = league();
  const key = `${L.seed}|${phase.leagueDay}`;
  let cached = optionCache.get(key);
  if (!cached) {
    if (optionCache.size >= 4) optionCache.clear();
    cached = gemOptions(phase);
    optionCache.set(key, cached);
  }
  let r = rng.next() * cached.total;
  const o = cached.options.find((x) => (r -= x.weight) <= 0) ?? cached.options[cached.options.length - 1];
  return o ? gemItem(o.g, o.v.level, o.v.quality, o.v.corrupted, rollXp(rng, o.g, o.v.level)) : null;
}
function gemOptions(phase) {
  const options = [];
  const L = league();
  for (const g of catalogGems) for (const v of variantsOf(g)) {
    const first = v.prices.findIndex((p) => p != null);
    if (first < 0) continue;
    const price = seriesAt(v.prices, phase.leagueDay);
    if (price != null && price > 0) options.push({ g, v, price, weight: Math.pow(Math.max(1, price), -0.3) * L.supplyFactor(g.name) });
  }
  return { options, total: options.reduce((s, x) => s + x.weight, 0) };
}
var synthetic = /* @__PURE__ */ new Map();
function variantsOf(g) {
  const own = gemVariants(g.name);
  const A = valuation.awakenedGems;
  if (own.length || !g.awakened || !A) return own;
  let out = synthetic.get(g.name);
  if (!out) {
    const tpl = gemByName.get(A.template);
    const shift = Math.max(0, g.maxLevel - (tpl?.maxLevel ?? g.maxLevel));
    const f = A.factor[0] * Math.pow(A.factor[1] / A.factor[0], unitHash(g.name));
    out = gemVariants(A.template).map((v) => {
      const level = v.level === 1 ? 1 : v.level + shift;
      return { ...v, name: g.name, level, variant: gemVariantOf(level, v.quality, v.corrupted), prices: v.prices.map((p) => p == null ? null : Math.max(1, Math.round(p * f))) };
    });
    synthetic.set(g.name, out);
  }
  return out;
}
function unitHash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
}
function gemPriceAt(it, day) {
  if (!it.gem) return null;
  const g = gemByName.get(it.name);
  const vs = g ? variantsOf(g) : gemVariants(it.name);
  if (!vs.length) return null;
  const q = it.quality ?? 0, c = !!it.corrupted;
  const exact = vs.find((v2) => v2.level === it.gem.level && v2.quality === q && v2.corrupted === c);
  const v = exact ?? vs.slice().sort((a, b) => (Number(a.corrupted !== c) - Number(b.corrupted !== c)) * 1e3 + (Math.abs(a.level - it.gem.level) - Math.abs(b.level - it.gem.level)) * 10 + Math.abs(a.quality - q) / 10 - Math.abs(b.quality - q) / 10)[0];
  const p = seriesAt(v.prices, day), first = v.prices.findIndex((x) => x != null);
  return p == null ? null : p * (first >= 0 ? league().gemPremium(g?.name ?? it.name, v.variant, first, day) : 1);
}

// src/domain/maps.ts
import { randomUUID as randomUUID3 } from "node:crypto";
import { readFileSync as readFileSync6 } from "node:fs";
import { join as join7 } from "node:path";

// src/domain/catalog.ts
import { readFileSync as readFileSync4 } from "node:fs";
import { join as join5 } from "node:path";
var dir = join5(DATA_DIR, "items");
var load2 = (f) => JSON.parse(readFileSync4(join5(dir, f), "utf8"));
var catalogBases = load2("bases.json");
var catalogMods = new Map(load2("mods.json").map((m) => [m.id, m]));
var pools = load2("pools.json");
try {
  for (const m of load2("extra-mods.json").mods) if (!catalogMods.has(m.id)) catalogMods.set(m.id, m);
} catch {
}
var descs = load2("descs.json");
var searchStats = load2("stats.json");
var baseByName = new Map(catalogBases.map((b) => [b.name, b]));
var catalogUniques = load2("uniques.json");
var rareWords = load2("words.json");
var veiledMods = load2("veiled.json");
var uniqueByName = new Map(catalogUniques.map((u2) => [u2.name, u2]));
var ascendancyNotables = load2("forbidden.json");
var anoints = load2("anoints.json");
var ringAnoints = load2("ring-anoints.json");
var modSources = load2("mod-sources.json");
var passiveName = new Map([...ascendancyNotables, ...anoints].map((p) => [p.hash, p.name]));
function holds(cond, v) {
  if (cond === "#") return true;
  if (cond.startsWith("!")) return v !== Number(cond.slice(1));
  const [a, b] = cond.split("|");
  if (b === void 0) return v === Number(a);
  return (a === "#" || v >= Number(a)) && (b === "#" || v <= Number(b));
}
var HANDLERS = {
  negate: (v) => -v,
  divide_by_one_hundred: (v) => v / 100,
  divide_by_one_hundred_2dp_if_required: (v) => v / 100,
  per_minute_to_per_second: (v) => v / 60,
  per_minute_to_per_second_2dp_if_required: (v) => v / 60,
  milliseconds_to_seconds: (v) => v / 1e3,
  divide_by_one_thousand: (v) => v / 1e3,
  locations_to_metres: (v) => v / 10,
  divide_by_five: (v) => v / 5,
  double: (v) => v * 2,
  divide_by_ten_1dp_if_required: (v) => v / 10,
  negate_and_double: (v) => -2 * v,
  times_twenty: (v) => v * 20,
  deciseconds_to_seconds: (v) => v / 10,
  divide_by_twelve: (v) => v / 12,
  divide_by_twenty: (v) => v / 20,
  divide_by_three: (v) => v / 3,
  times_one_point_five: (v) => v * 1.5,
  plus_two_hundred: (v) => v + 200,
  old_leech_percent: (v) => v / 5,
  old_leech_permyriad: (v) => v / 500
};
var DECIMALS = { per_minute_to_per_second: 1, divide_by_ten_1dp_if_required: 1, milliseconds_to_seconds: 2 };
var fmt = (v, spec, dp = 2) => {
  const f = 10 ** dp;
  const r = Math.round(v * f) / f;
  return (spec.includes("+") && r > 0 ? "+" : "") + String(r);
};
function renderMod(def, values, table = descs) {
  const valueOf = (stat) => {
    const i = def.stats.findIndex((s) => s.id === stat);
    return i >= 0 ? values[i] : 0;
  };
  const out = [];
  for (const l of def.lines) {
    const d = table[l.desc];
    const vals = d.stats.map(valueOf);
    if (vals.length && vals.every((v) => v === 0)) continue;
    const variant = d.variants.find((v) => v.when.every((c, i) => holds(c, vals[i])));
    if (!variant) continue;
    const shown = vals.slice();
    const dps = vals.map(() => 2);
    for (const [h, n] of variant.handlers) if (HANDLERS[h]) {
      shown[n - 1] = HANDLERS[h](shown[n - 1]);
      if (DECIMALS[h] !== void 0) dps[n - 1] = DECIMALS[h];
    }
    const BREAK = String.fromCharCode(92) + "n";
    const parts = [];
    variant.text.split(BREAK).forEach((part, pi) => {
      let next = 0;
      const used = [];
      const text = part.replace(/\{(\d*)(?::([^}]*))?\}/g, (_m, idx, spec = "") => {
        const i = idx === "" ? next++ : Number(idx);
        used.push(shown[i]);
        if (variant.handlers.some(([h, n]) => h === "passive_hash" && n === i + 1)) return passiveName.get(vals[i]) ?? String(vals[i]);
        return fmt(shown[i], spec, dps[i]);
      }).replace(/\[(?:[^\]|]*\|)?([^\]]*)\]/g, "$1");
      let value = used.length > 1 && l.avg[pi] ? (used[0] + used[1]) / 2 : used[0];
      if (value !== void 0 && variant.handlers.some(([h]) => h === "negate") && /reduced|less/.test(part)) value = -value;
      const trade = l.trade[pi];
      parts.push({ text: (def.prefix ?? "") + text, ...trade ? { trade } : {}, ...value !== void 0 ? { value: Math.round(value * 100) / 100 } : {} });
    });
    if (parts.length > 1 && !parts.some((x) => x.trade)) {
      const id = tradeByTemplate().get(variant.text.split(BREAK).map((x) => x.replace(/\{[^}]*\}/g, "#")).join("\n").toLowerCase());
      if (id) parts[0] = { ...parts[0], trade: id };
    }
    out.push(...parts);
  }
  return out;
}
var templates;
function tradeByTemplate() {
  if (!templates) {
    templates = /* @__PURE__ */ new Map();
    for (const g of searchStats) if (g.id === "explicit") for (const e of g.entries) {
      const k = e.text.toLowerCase();
      if (!templates.has(k)) templates.set(k, e.id);
    }
  }
  return templates;
}
var MAP_PROPERTY_STATS = { iiq: "map_item_drop_quantity_+%", iir: "map_item_drop_rarity_+%", pack: "map_pack_size_+%" };
var mapPropertyStats = new Set(Object.values(MAP_PROPERTY_STATS));
var sum = (mods, stat) => {
  let t = 0;
  for (const m of mods) {
    const def = catalogMods.get(m.id);
    if (!def) continue;
    def.stats.forEach((s, i) => {
      if (s.id === stat) t += m.values[i];
    });
  }
  return t;
};
function computeProps(item, base) {
  const all = [...item.implicits ?? [], ...item.mods ?? []];
  const s = (id) => sum(all, id);
  const q = item.quality ?? 0;
  const props = {};
  if (base.armour) {
    const pct = item.basePercentile ?? 100;
    const roll = (r) => Math.round(r[0] + (r[1] - r[0]) * pct / 100);
    const inc = (own) => 100 + s(own) + q;
    const arInc = inc("local_physical_damage_reduction_rating_+%") + s("local_armour_and_evasion_+%") + s("local_armour_and_energy_shield_+%") + s("local_armour_and_evasion_and_energy_shield_+%");
    const evInc = inc("local_evasion_rating_+%") + s("local_armour_and_evasion_+%") + s("local_evasion_and_energy_shield_+%") + s("local_armour_and_evasion_and_energy_shield_+%");
    const esInc = inc("local_energy_shield_+%") + s("local_armour_and_energy_shield_+%") + s("local_evasion_and_energy_shield_+%") + s("local_armour_and_evasion_and_energy_shield_+%");
    const ar = Math.round((roll(base.armour.ar) + s("local_base_physical_damage_reduction_rating")) * arInc / 100);
    const ev = Math.round((roll(base.armour.ev) + s("local_base_evasion_rating")) * evInc / 100);
    const es = Math.round((roll(base.armour.es) + s("local_energy_shield")) * esInc / 100);
    const ward = Math.round((roll(base.armour.ward) + s("local_ward")) * inc("local_ward_+%") / 100);
    if (ar) props.ar = ar;
    if (ev) props.ev = ev;
    if (es) props.es = es;
    if (ward) props.ward = ward;
  }
  if (base.block) props.block = base.block + s("local_additional_block_chance_%");
  if (base.weapon) {
    const w = base.weapon;
    const pInc = (100 + s("local_physical_damage_+%") + q) / 100;
    const pmin = Math.round((w.min + s("local_minimum_added_physical_damage")) * pInc);
    const pmax = Math.round((w.max + s("local_maximum_added_physical_damage")) * pInc);
    const ele = [];
    for (const e of ["fire", "cold", "lightning"]) {
      const lo = s(`local_minimum_added_${e}_damage`), hi = s(`local_maximum_added_${e}_damage`);
      if (hi) ele.push([lo, hi, e]);
    }
    const cmin = s("local_minimum_added_chaos_damage"), cmax = s("local_maximum_added_chaos_damage");
    const aps = Math.round(w.aps * (100 + s("local_attack_speed_+%"))) / 100;
    const crit = Math.round(w.crit * (100 + s("local_critical_strike_chance_+%"))) / 100;
    const pdps = Math.round((pmin + pmax) / 2 * aps * 10) / 10;
    const edps = Math.round(ele.reduce((t, [a, b]) => t + (a + b) / 2, 0) * aps * 10) / 10;
    const cdps = Math.round((cmin + cmax) / 2 * aps * 10) / 10;
    Object.assign(props, { pmin, pmax, ele, ...cmax ? { chaos: [cmin, cmax] } : {}, aps, crit, range: w.range, pdps, edps, dps: Math.round((pdps + edps + cdps) * 10) / 10 });
  }
  return props;
}
var ID = (n) => `explicit.stat_${n}`;
var PSEUDO = [
  ["pseudo.pseudo_total_life", [[ID("3299347043"), 1], [ID("4080418644"), 0.5], [ID("1379411836"), 0.5], [ID("538848803"), 0.5], [ID("1535626285"), 0.5]]],
  ["pseudo.pseudo_total_mana", [[ID("1050105434"), 1], [ID("328541901"), 0.5], [ID("1379411836"), 0.5], [ID("1535626285"), 0.5], [ID("2300185227"), 0.5]]],
  ["pseudo.pseudo_total_energy_shield", [[ID("3489782002"), 1]]],
  ["pseudo.pseudo_total_strength", [[ID("4080418644"), 1], [ID("1379411836"), 1], [ID("538848803"), 1], [ID("1535626285"), 1]]],
  ["pseudo.pseudo_total_dexterity", [[ID("3261801346"), 1], [ID("1379411836"), 1], [ID("538848803"), 1], [ID("2300185227"), 1]]],
  ["pseudo.pseudo_total_intelligence", [[ID("328541901"), 1], [ID("1379411836"), 1], [ID("1535626285"), 1], [ID("2300185227"), 1]]],
  ["pseudo.pseudo_total_all_attributes", [[ID("1379411836"), 1]]],
  ["pseudo.pseudo_total_fire_resistance", [[ID("3372524247"), 1], [ID("2901986750"), 1], [ID("2915988346"), 1], [ID("3441501978"), 1]]],
  ["pseudo.pseudo_total_cold_resistance", [[ID("4220027924"), 1], [ID("2901986750"), 1], [ID("2915988346"), 1], [ID("4277795662"), 1]]],
  ["pseudo.pseudo_total_lightning_resistance", [[ID("1671376347"), 1], [ID("2901986750"), 1], [ID("3441501978"), 1], [ID("4277795662"), 1]]],
  ["pseudo.pseudo_total_all_elemental_resistances", [[ID("2901986750"), 1]]],
  ["pseudo.pseudo_increased_rarity", [[ID("3917489142"), 1]]],
  ["pseudo.pseudo_total_chaos_resistance", [[ID("2923486259"), 1]]],
  ["pseudo.pseudo_total_elemental_resistance", [[ID("3372524247"), 1], [ID("4220027924"), 1], [ID("1671376347"), 1], [ID("2901986750"), 3], [ID("2915988346"), 2], [ID("3441501978"), 2], [ID("4277795662"), 2]]],
  ["pseudo.pseudo_total_resistance", [[ID("3372524247"), 1], [ID("4220027924"), 1], [ID("1671376347"), 1], [ID("2901986750"), 3], [ID("2915988346"), 2], [ID("3441501978"), 2], [ID("4277795662"), 2], [ID("2923486259"), 1]]]
];
function resistanceCounts(stats) {
  const ele = ["fire", "cold", "lightning"].filter((e) => (stats[`pseudo.pseudo_total_${e}_resistance`] ?? 0) > 0).length;
  const res = ele + ((stats["pseudo.pseudo_total_chaos_resistance"] ?? 0) > 0 ? 1 : 0);
  return { ...ele ? { "pseudo.pseudo_count_elemental_resistances": ele } : {}, ...res ? { "pseudo.pseudo_count_resistances": res } : {} };
}
function computeStats(item) {
  const out = {};
  const add = (id, v) => {
    out[id] = Math.round(((out[id] ?? 0) + v) * 100) / 100;
  };
  const both = /* @__PURE__ */ new Map();
  for (const [section, list] of [["implicit", item.implicits ?? []], ["explicit", item.mods ?? []], ["enchant", item.enchants ?? []]]) {
    for (const m of list) for (const l of m.lines) {
      if (!l.trade || l.value === void 0) continue;
      add(l.trade, l.value);
      const hash = l.trade.slice(l.trade.indexOf(".") + 1);
      both.set(hash, (both.get(hash) ?? 0) + l.value);
      void section;
    }
  }
  for (const [pid, parts] of PSEUDO) {
    let t = 0;
    for (const [id, f] of parts) t += (both.get(id.slice(id.indexOf(".") + 1)) ?? 0) * f;
    if (t) add(pid, Math.floor(t));
  }
  Object.assign(out, resistanceCounts(out));
  const ms = item.mods ?? [];
  const pre = ms.filter((m) => m.kind === "prefix").length, suf = ms.filter((m) => m.kind === "suffix").length;
  if (item.rarity !== "unique") {
    const rules = affixRules(baseByName.get(item.baseType)?.implicits ?? []);
    const side = (n) => item.rarity === "normal" ? 0 : item.rarity === "magic" ? Math.min(1, n) : item.category?.startsWith("jewel") ? Math.min(2, n) : n;
    const capP = side(rules.prefixes), capS = side(rules.suffixes);
    add("pseudo.pseudo_number_of_prefix_mods", pre);
    add("pseudo.pseudo_number_of_suffix_mods", suf);
    add("pseudo.pseudo_number_of_affix_mods", pre + suf);
    add("pseudo.pseudo_number_of_empty_prefix_mods", Math.max(0, capP - pre));
    add("pseudo.pseudo_number_of_empty_suffix_mods", Math.max(0, capS - suf));
    add("pseudo.pseudo_number_of_empty_affix_mods", Math.max(0, capP + capS - pre - suf));
  }
  return out;
}
function affixRules(implicitIds) {
  const r = { prefixes: 3, suffixes: 3, prefixEffect: 0, suffixEffect: 0, locked: false };
  for (const id of implicitIds) for (const s of catalogMods.get(id)?.stats ?? []) {
    if (s.id === "local_maximum_prefixes_allowed_+") r.prefixes += s.max;
    else if (s.id === "local_maximum_suffixes_allowed_+") r.suffixes += s.max;
    else if (s.id === "local_prefix_mod_effect_+%") r.prefixEffect += s.max;
    else if (s.id === "local_suffix_mod_effect_+%") r.suffixEffect += s.max;
    else if (s.id === "local_explicit_mod_effect_+%") {
      r.prefixEffect += s.max;
      r.suffixEffect += s.max;
    } else if (s.id === "local_implicit_mod_cannot_be_changed" && s.max) r.locked = true;
  }
  r.prefixes = Math.max(0, r.prefixes);
  r.suffixes = Math.max(0, r.suffixes);
  return r;
}
var withEffect = (values, effect) => effect ? values.map((v) => Math.trunc(v * (100 + effect) / 100)) : values;
var effectOf = (rules, kind) => kind === "prefix" ? rules.prefixEffect : kind === "suffix" ? rules.suffixEffect : 0;

// src/domain/misc.ts
import { randomUUID as randomUUID2 } from "node:crypto";
import { readFileSync as readFileSync5 } from "node:fs";
import { join as join6 } from "node:path";
var miscData = JSON.parse(readFileSync5(join6(DATA_DIR, "items", "misc.json"), "utf8"));
var groupByKey = new Map(miscData.groups.map((g) => [g.key, g]));
var byKey2 = new Map(miscData.items.map((e) => [`${e.id}|${e.unique ?? ""}`, e]));
var miscEntry = (baseId, unique2) => byKey2.get(`${baseId}|${unique2 ?? ""}`);
var miscBaseIds = new Set(miscData.items.map((e) => e.id));
function pointsAt(points, day) {
  let v = points[1] ?? 0;
  for (let i = 0; i < points.length && points[i] <= day; i += 2) v = points[i + 1];
  return v;
}
var entryPrice = (e, day) => pointsAt(e.price, day) * league().priceFactor(e.unique ?? e.name);
function miscPrice(item, day) {
  const e = item.misc && miscEntry(item.misc.base, item.rarity === "unique" ? item.name : void 0);
  return e ? entryPrice(e, day) : null;
}
function miscItem(e, id = randomUUID2(), ilvl = e.ilvl) {
  const g = groupByKey.get(e.group);
  const rarity = e.unique ? "unique" : g.kind === "magic" ? "magic" : "normal";
  return {
    id,
    name: e.unique ?? e.name,
    baseType: e.name,
    slot: "misc",
    rarity,
    category: g.category,
    class: g.label,
    ilvl,
    w: e.w,
    h: e.h,
    meta: false,
    icon: e.icon,
    misc: { group: e.group, base: e.id }
  };
}
function generateMisc(rng, phase) {
  const g = rng.pick(miscData.groups);
  const e = rng.weighted(miscData.items.filter((x) => x.group === g.key), (x) => 1 / Math.sqrt(Math.max(1, entryPrice(x, phase.leagueDay))));
  return e ? miscItem(e) : null;
}
function blightedMapPrice(tier, ravaged, day) {
  const p = (ravaged ? miscData.blight.ravaged : miscData.blight.blighted)[Math.min(16, Math.max(1, tier)) - 1];
  return p ? pointsAt(p, day) : null;
}

// src/domain/maps.ts
var VALDO = "Valdo Map";
var NIGHTMARE = "Nightmare Map";
var VALDO_SHARE = 0.04;
var NIGHTMARE_SHARE = 0.04;
var UNIQUE_SHARE = 0.06;
var BLIGHT_SHARE = 0.1;
var RAVAGED_SHARE = 0.25;
var ORIGINATOR_SHARE = 0.3;
var EIGHT_MOD_SHARE = 0.5;
var ANY_TIER_SHARE = 0.6;
var uniqueMaps = JSON.parse(readFileSync6(join7(DATA_DIR, "items", "unique-maps.json"), "utf8"));
var mapTierPrice = (tier) => Math.round(1 + 4 * (Math.min(16, Math.max(1, tier)) - 1) / 15);
var NIGHTMARE_PRICE = 25;
var ORIGINATOR_FACTOR = 3;
var EIGHT_MOD_FACTOR = 2;
var uniqueMapPrice = (tier) => 4 + tier;
function mapPrice(item, price, day = 0) {
  const m = item.map;
  if (m?.reward) return price(m.reward);
  if (m?.blight) return blightedMapPrice(m.tier, m.blight === "ravaged", day) ?? mapTierPrice(m.tier);
  const base = item.rarity === "unique" ? uniqueMapPrice(m?.tier ?? 1) : item.baseType === NIGHTMARE ? NIGHTMARE_PRICE : mapTierPrice(m?.tier ?? 1);
  return base * (m?.originator ? ORIGINATOR_FACTOR : 1) * ((item.mods?.length ?? 0) > 6 ? EIGHT_MOD_FACTOR : 1);
}
function generateMap(rng, phase) {
  const r0 = rng.next();
  if (r0 < VALDO_SHARE) return valdoMap(rng, phase);
  if (r0 < VALDO_SHARE + NIGHTMARE_SHARE) return rolledMap(rng, NIGHTMARE, 17);
  if (r0 < VALDO_SHARE + NIGHTMARE_SHARE + UNIQUE_SHARE) return uniqueMap(rng);
  const top = Math.min(16, 4 + phase.leagueDay);
  const tier = rng.next() < ANY_TIER_SHARE ? rng.int(1, 16) : Math.max(1, top - rng.int(0, 5));
  return rolledMap(rng, `Map (Tier ${tier})`, tier);
}
function rolledMap(rng, baseType, tier) {
  const base = baseByName.get(baseType);
  if (!base) return null;
  const r = rng.next(), rarity = r < 0.25 ? "normal" : r < 0.5 ? "magic" : "rare";
  const item = mapItem(rarity === "rare" ? rareName(rng, base) : base.name, base.name, tier, rarity);
  const corrupted = rarity === "rare" && rng.next() < 0.3;
  const originator = tier >= 16 && rng.next() < ORIGINATOR_SHARE;
  const eight = originator && corrupted && rng.next() < EIGHT_MOD_SHARE;
  rollMapMods(rng, item, base.pool, rarity === "normal" ? [0, 0] : rarity === "magic" ? [rng.int(0, 1), 1] : eight ? [4, 4] : [rng.int(2, 3), rng.int(2, 3)]);
  if (corrupted) item.corrupted = true;
  if (originator) item.map.originator = true;
  else if (tier <= 16 && rng.next() < BLIGHT_SHARE) item.map.blight = tier >= 14 && rng.next() < RAVAGED_SHARE ? "ravaged" : "blighted";
  item.stats = computeStats(item);
  return item;
}
function uniqueMap(rng) {
  const u2 = uniqueMaps[rng.int(0, uniqueMaps.length - 1)];
  const baseType = `Map (Tier ${Math.min(16, u2.tier)})`;
  if (!baseByName.has(baseType)) return null;
  const item = { ...mapItem(u2.name, baseType, u2.tier, "normal"), rarity: "unique", icon: u2.icon };
  if (rng.next() < 0.2) item.corrupted = true;
  item.stats = computeStats(item);
  return item;
}
function valdoMap(rng, phase) {
  const base = baseByName.get(VALDO), reward = generateUnique(rng, phase);
  if (!base || !reward) return null;
  const item = mapItem(rareName(rng, base), VALDO, 17, "rare");
  item.map = { tier: 17, reward: { ...reward, foil: void 0, foilFactor: void 0, foilMinDivines: void 0 } };
  rollMapMods(rng, item, base.pool, [3, 3]);
  item.stats = computeStats(item);
  return item;
}
function mapItem(name, baseType, tier, rarity) {
  const base = baseByName.get(baseType);
  return { id: randomUUID3(), name, baseType, slot: "map", rarity, category: "map", class: base.class, ilvl: 67 + tier, w: 1, h: 1, meta: false, icon: base.icon, map: { tier } };
}
function rollMapMods(rng, item, pool, [pre, suf]) {
  const entries = poolOf(pool, item.ilvl);
  const mods = [], families = /* @__PURE__ */ new Set(), map = item.map;
  for (const [gen, n] of [[1, pre], [2, suf]]) {
    for (let i = 0; i < n; i++) {
      const e = rng.weighted(entries.filter((x) => x.def.generation === gen && !x.def.families.some((f) => families.has(f))), (x) => x.weight);
      if (!e) break;
      e.def.families.forEach((f) => families.add(f));
      const mod = rollMod(rng, e.def, gen === 1 ? "prefix" : "suffix", e);
      for (const [k, stat] of Object.entries(MAP_PROPERTY_STATS)) {
        const i2 = e.def.stats.findIndex((s) => s.id === stat);
        if (i2 >= 0) map[k] = (map[k] ?? 0) + mod.values[i2];
      }
      mods.push(mod);
    }
  }
  item.mods = mods;
}

// src/domain/reasons.ts
import { readFileSync as readFileSync9 } from "node:fs";
import { join as join10 } from "node:path";

// src/domain/mod-profile.ts
import { readFileSync as readFileSync8 } from "node:fs";
import { join as join9 } from "node:path";

// src/domain/usage.ts
import { readFileSync as readFileSync7 } from "node:fs";
import { join as join8 } from "node:path";
var buildDemand = JSON.parse(readFileSync7(join8(DATA_DIR, "build-demand.json"), "utf8"));
var U = { rateExp: 0.5, rateMin: 0.5, rateMax: 2, topBaseShare: 0.05, uniqueFullShare: 0.05, uniqueLift: 0.3, startDays: 7, ...valuation.usage };
function buildKeysOf(item) {
  const base = item.category && buildDemand.slots[item.category] ? item.category : item.slot;
  return [base, ...Object.keys(buildDemand.slots).filter((k) => k.endsWith("|" + base))];
}
var buildScore = (key, modIds) => modIds.map((id) => buildShareOf(key, id) ?? 0).sort((a, b) => b - a).slice(0, 3).reduce((a, x) => a + x, 0) / 3;
function buildShareOf(key, modId) {
  const s = buildDemand.slots[key];
  if (!s) return null;
  let best = 0;
  for (const l of catalogMods.get(modId)?.lines ?? []) for (const t of l.trade) if (t) best = Math.max(best, s.stats["explicit" + t.slice(t.indexOf("."))]?.share ?? 0);
  return best;
}
var wornTopBases = () => ({
  categories: new Set(Object.keys(buildDemand.bases ?? {})),
  bases: new Set(Object.values(buildDemand.bases ?? {}).flatMap((t) => Object.entries(t.bases).filter(([, s]) => s >= U.topBaseShare).map(([b]) => b)))
});
var uniqueBuilds = /* @__PURE__ */ new Map();
for (const [name, u2] of Object.entries(buildDemand.uniques)) {
  const n = name.replace(/^Foulborn /, "");
  uniqueBuilds.set(n, (uniqueBuilds.get(n) ?? 0) + u2.builds);
}
var uniqueShare = (name) => (uniqueBuilds.get(name.replace(/^Foulborn /, "")) ?? 0) / buildDemand.builds;
var shares = [...uniqueBuilds.values()].map((n) => n / buildDemand.builds).sort((a, b) => a - b);
var uniqueRef = shares[Math.floor(shares.length / 2)] ?? 2e-3;
function uniqueUsePremium(name, availability, day) {
  const worn2 = Math.min(1, uniqueShare(name) / U.uniqueFullShare);
  const scarcity = Math.max(1 - Math.max(0, day) / U.startDays, 1 - availability, 0);
  return 1 + U.uniqueLift * worn2 * Math.min(1, scarcity);
}

// src/domain/mod-profile.ts
var rareMatrix = JSON.parse(readFileSync8(join9(DATA_DIR, "rare-matrix.json"), "utf8"));
var K = rareMatrix.archetypes.list.length;
var ARCHETYPES = rareMatrix.archetypes.list;
var POISON_CLASSES = new Set(rareMatrix.statClasses.poisonClassIds);
var POISON_FAMILIES = new Set(rareMatrix.statClasses.poisonFamilies);
var DONOR_CLASSES = new Set(rareMatrix.craftingBases.magicDonorRules.donorStatClasses);
var FRACTURE_CHASE_CLASSES = new Set(rareMatrix.craftingBases.fracturedRules.chaseClasses);
var COMPILED_RULES = rareMatrix.statClasses.rules.map((r) => ({
  id: r.id,
  tier: r.tier,
  families: r.match.families ? new Set(r.match.families) : void 0,
  statIds: r.match.statIds ? new Set(r.match.statIds) : void 0,
  patterns: r.match.statIdPatterns ? r.match.statIdPatterns.map((p) => new RegExp(p)) : void 0,
  requirePositive: r.match.requirePositive,
  requireMaxAtMost: r.match.requireMaxAtMost
}));
var worn = wornTopBases();
var TOP_BASES = new Set(worn.bases);
for (const [category, list] of Object.entries(rareMatrix.craftingBases.topBasesByCategory)) {
  if (!worn.categories.has(category)) for (const name of list) TOP_BASES.add(name);
}
var ZERO_VEC = new Float32Array(K);
var EMPTY_PROFILE = {
  vec: ZERO_VEC,
  maxUtility: 0,
  isUseful: false,
  primaryClass: "junk",
  primaryTier: "junk",
  classes: [],
  isDonorClass: false,
  isFractureChase: false,
  families: [],
  isNotable: false,
  generation: 0,
  eldritchRank: 0
};
var CLASS_TIER_MAP = new Map(COMPILED_RULES.map((r) => [r.id, r.tier]));
var TIER_RANK = { chase: 3, core: 2, support: 1, junk: 0 };
function classifyStat(stat, def) {
  for (const r of COMPILED_RULES) {
    let hit = false;
    if (r.statIds && r.statIds.has(stat.id)) hit = true;
    if (!hit && r.patterns) {
      for (let i = 0; i < r.patterns.length; i++) {
        if (r.patterns[i].test(stat.id)) {
          hit = true;
          break;
        }
      }
    }
    if (!hit && r.families && !r.statIds && !r.patterns) {
      for (let i = 0; i < def.families.length; i++) {
        if (r.families.has(def.families[i])) {
          hit = true;
          break;
        }
      }
    }
    if (!hit) continue;
    if (r.requirePositive && stat.max <= 0) continue;
    if (r.requireMaxAtMost !== void 0 && stat.max > r.requireMaxAtMost) continue;
    return r;
  }
  return null;
}
var modProfiles = /* @__PURE__ */ new Map();
var HYBRID_SECOND = rareMatrix.statClasses.hybridSecondLineFactor;
var USEFUL_THRESHOLD = rareMatrix.statClasses.usefulThreshold;
for (const [id, def] of catalogMods) {
  let eldritchRank = 0;
  if (def.generation === 28 || def.generation === 29) {
    const c = id.charCodeAt(id.length - 1) - 48;
    if (c >= 1 && c <= 6) eldritchRank = c;
  }
  let poisoned = false;
  for (let i = 0; i < def.families.length; i++) {
    if (POISON_FAMILIES.has(def.families[i])) {
      poisoned = true;
      break;
    }
  }
  const matchedClasses = [];
  let bestTier = "junk";
  if (!poisoned) {
    for (let i = 0; i < def.stats.length; i++) {
      const rule = classifyStat(def.stats[i], def);
      if (!rule) continue;
      if (POISON_CLASSES.has(rule.id)) {
        poisoned = true;
        break;
      }
      if (rule.tier !== "junk") {
        if (!matchedClasses.includes(rule.id)) matchedClasses.push(rule.id);
        if (TIER_RANK[rule.tier] > TIER_RANK[bestTier]) bestTier = rule.tier;
      }
    }
  }
  if (poisoned || matchedClasses.length === 0) {
    modProfiles.set(id, {
      ...EMPTY_PROFILE,
      families: def.families,
      isNotable: id.startsWith("AfflictionNotable"),
      generation: def.generation,
      eldritchRank
    });
    continue;
  }
  const vec = new Float32Array(K);
  let maxUtility = 0;
  let primaryClass = matchedClasses[0];
  let primaryScore = -1;
  for (let b = 0; b < K; b++) {
    const wMap = ARCHETYPES[b].weights;
    let w1 = 0, w2 = 0;
    for (let i = 0; i < matchedClasses.length; i++) {
      const c = matchedClasses[i];
      const w = wMap[c] ?? 0;
      if (w > w1) {
        w2 = w1;
        w1 = w;
      } else if (w > w2) {
        w2 = w;
      }
      if (w > primaryScore) {
        primaryScore = w;
        primaryClass = c;
      }
    }
    const v = Math.min(1, w1 + (w2 > 0 ? HYBRID_SECOND * w2 : 0));
    vec[b] = v;
    if (v > maxUtility) maxUtility = v;
  }
  const primaryTier = CLASS_TIER_MAP.get(primaryClass) ?? bestTier;
  const effectiveTier = TIER_RANK[bestTier] > TIER_RANK[primaryTier] ? bestTier : primaryTier;
  let isDonor = false;
  let isFracChase = false;
  for (let i = 0; i < matchedClasses.length; i++) {
    if (DONOR_CLASSES.has(matchedClasses[i])) isDonor = true;
    if (FRACTURE_CHASE_CLASSES.has(matchedClasses[i])) isFracChase = true;
  }
  modProfiles.set(id, {
    vec,
    maxUtility,
    isUseful: maxUtility >= USEFUL_THRESHOLD,
    primaryClass,
    primaryTier: effectiveTier,
    classes: matchedClasses,
    isDonorClass: isDonor,
    isFractureChase: isFracChase,
    families: def.families,
    isNotable: id.startsWith("AfflictionNotable"),
    generation: def.generation,
    eldritchRank
  });
}
function hasStrongMod(item) {
  for (const m of item.mods ?? []) {
    if (m.crafted || m.veiled || m.tier < 1 || m.tier > 2) continue;
    const p = modProfiles.get(m.id);
    if (p && p.isUseful && (p.primaryTier === "chase" || p.primaryTier === "core")) return true;
  }
  return false;
}
function isModUseful(modId) {
  return modProfiles.get(modId)?.isUseful ?? false;
}
function getModProfile(modId) {
  return modProfiles.get(modId);
}
var baseDropRank = /* @__PURE__ */ new Map();
for (const b of catalogBases) {
  const rank = catalogBases.filter((x) => x.category === b.category && x.dropLevel > b.dropLevel).length;
  baseDropRank.set(b.name, rank);
}
var DIV_W4_REF = seriesAt(ninja?.currency.divine, 27) ?? 193;
function craftingBaseValueChaos(item, phase, divChaos) {
  if (item.corrupted || item.mirrored) return 0;
  const infKeys = item.influences ? Object.keys(item.influences) : [];
  const ninjaBase = basePriceAt(item.baseType, infKeys, item.ilvl, phase.leagueDay);
  let baseVal = 0;
  if (ninjaBase != null && ninjaBase > 0) {
    baseVal = ninjaBase;
  } else {
    const base = baseByName.get(item.baseType);
    const prem = specialsTable.premiumBases[item.baseType];
    if (prem && prem.minDivines != null) {
      baseVal = prem.minDivines * divChaos;
    } else if (base && base.dropLevel >= 60) {
      const bp = rareMatrix.craftingBases.ilvlBreakpoints.find((x) => item.ilvl >= x.minIlvl);
      const f = bp?.factor ?? 0;
      const rank = baseDropRank.get(item.baseType) ?? 99;
      const rf = rank === 0 ? 1.5 : rank === 1 ? 1.25 : rank === 2 ? 1.1 : 0.6;
      const topMult = TOP_BASES.has(item.baseType) ? 1.6 : 1;
      const baseScale = item.ilvl >= 82 ? divChaos / DIV_W4_REF : starterScaleAtDay(phase.leagueDay);
      baseVal = 4 * f * rf * topMult * baseScale;
    }
    if (item.ilvl < 82) {
      const at82 = basePriceAt(item.baseType, infKeys, 82, phase.leagueDay);
      if (at82 != null && at82 > 0) baseVal = Math.min(baseVal, at82);
    }
  }
  const oq = rareMatrix.craftingBases.overQuality;
  if ((item.quality ?? 0) >= oq.minQuality && oq.appliesToSlots.includes(item.slot)) {
    baseVal *= 1 + ((item.quality ?? 20) - 20) * oq.factorPerPointOver20;
    if ((item.quality ?? 0) >= 28 && TOP_BASES.has(item.baseType)) {
      baseVal = Math.max(baseVal, 25 * (divChaos / DIV_W4_REF)) * oq.extraTopBaseMultiplierAt28Plus;
    }
  }
  if ((item.basePercentile ?? 0) >= oq.highBasePercentileThreshold && TOP_BASES.has(item.baseType) && item.ilvl >= 85) {
    baseVal *= oq.highBasePercentileBonus;
  }
  if (item.split && baseVal > 0) {
    baseVal *= 0.65;
  } else if (ninjaBase == null && !item.split && specialsTable.premiumBases[item.baseType] && item.ilvl >= 84) {
    baseVal *= rareMatrix.craftingBases.nonSplitMultiplierOnPremium;
  }
  if (item.synthesised && item.implicits?.length) {
    const sr = rareMatrix.implicitRules?.synthesised;
    const floorDiv = sr?.chaseBaseFloorDivines ?? 2;
    let chaseSynth = 0;
    for (let i = 0; i < item.implicits.length; i++) {
      const mp = modProfiles.get(item.implicits[i].id);
      if (mp && mp.primaryTier === "chase" && mp.maxUtility >= 0.75) chaseSynth++;
    }
    if (chaseSynth > 0) {
      const synthFloor = floorDiv * divChaos * (chaseSynth >= 2 ? 2.5 : 1);
      if (synthFloor > baseVal) baseVal = synthFloor;
    }
  }
  return baseVal;
}
function starterScaleAtDay(day) {
  const s = rareMatrix.phaseScaling.starterScaleByPhase;
  const d1 = s.day1 ?? 2.5, w1 = s.week1 ?? 1.2, w4 = s.week4 ?? 1, late = s.late ?? 0.55;
  if (day <= 1) return d1;
  if (day <= 6) return d1 + (w1 - d1) * (day - 1) / 5;
  if (day <= 27) return w1 + (w4 - w1) * (day - 6) / 21;
  if (day <= 70) return w4 + (late - w4) * (day - 27) / 43;
  return late;
}

// src/domain/reasons.ts
var curation = JSON.parse(readFileSync9(join10(DATA_DIR, "curation.json"), "utf8"));
{
  const n = Number(process.env.LE_REASON_MIN_CHAOS);
  if (process.env.LE_REASON_MIN_CHAOS && Number.isFinite(n) && n >= 0) curation.minChaos = n;
}
var explicit = (it) => (it.mods ?? []).filter((m) => !m.crafted && !m.veiled);
var usefulExplicit = (it) => explicit(it).filter((m) => isModUseful(m.id));
var tierAtMost = (m, t) => m.tier > 0 && m.tier <= t;
var isMs = (m) => m.id.startsWith("MovementVelocity") || (catalogMods.get(m.id)?.stats.some((s) => s.id === "base_movement_velocity_+%") ?? false);
function reasonsOf(it) {
  if (it.rarity === "unique" || it.rarity === "gem") return [];
  const C = curation, out = [];
  const ex = explicit(it);
  const uex = usefulExplicit(it);
  const t1 = uex.filter((m) => m.tier === 1).length;
  if (t1 >= C.tier1Count) out.push("tier1");
  if (uex.filter((m) => tierAtMost(m, C.goodTier)).length >= C.goodModsCount || uex.filter((m) => tierAtMost(m, 2)).length >= C.goodModsTight) out.push("goodMods");
  if (ex.some((m) => C.keyMods.some((k) => m.id.includes(k)) && tierAtMost(m, 3))) out.push("keyMod");
  if (ex.some((m) => m.fractured && tierAtMost(m, C.fracturedTier))) out.push("fractured");
  if (it.synthesised) out.push("synthesised");
  if (it.eldritch && (it.implicits ?? []).some((m) => tierAtMost(m, C.eldritchTier))) out.push("eldritch");
  if (it.corrupted && it.rarity === "rare" && (it.implicits?.length ?? 0) > 0 && !it.synthesised && !it.eldritch) out.push("corrupted");
  if (it.doubleCorrupted) out.push("doubleCorrupted");
  if (ex.some((m) => m.id.startsWith("RecombinatorSpecial"))) out.push("recombined");
  const inf = Object.keys(it.influences ?? {}).length;
  if (inf >= 1) out.push("influenced");
  if (inf >= 2) out.push("doubleInfluenced");
  if (it.veiled) out.push("veiled");
  if ((it.rarity === "normal" || it.rarity === "magic") && it.ilvl >= C.craftBaseIlvl) out.push("craftBase");
  if (specialsTable.premiumBases[it.baseType]) out.push("premiumBase");
  if (it.special) out.push("special");
  if (isCombo(it)) out.push("combo");
  if (elevatedCount(it)) out.push("elevated");
  return out;
}
var elevatedCount = (it) => (it.mods ?? []).filter((m) => catalogMods.get(m.id)?.tags.includes("elevated")).length;
function isCombo(it) {
  const c = curation.value.combo;
  const good = explicit(it).filter((m) => tierAtMost(m, c.comboTier)).length >= c.comboMods;
  return good && (it.synthesised && (it.implicits?.length ?? 0) >= 2 && !!it.corrupted || !!it.doubleCorrupted && it.rarity === "rare");
}
var isBoots = (it) => it.slot === "boots" || it.category === "armour.boots";
var needsMovementSpeed = (it) => isBoots(it) && (it.rarity === "rare" || it.rarity === "magic") && !it.corrupted && !it.mirrored && it.identified !== false && !explicit(it).some(isMs);
var bootsExcused = (r) => r.some((x) => x === "influenced" || x === "fractured" || x === "synthesised" || x === "eldritch" || x === "craftBase" || x === "special" || x === "recombined");
function valueWithReasons(it, value) {
  if (it.rarity === "gem" || it.identified === false) return value;
  const V = curation.value;
  if ((it.quality ?? 0) > 20) value *= 1 + ((it.quality ?? 0) - 20) * (V.qualityPerPointOver20 ?? 0);
  if (it.rarity === "unique") {
    let f2 = 1;
    if (it.foil) f2 *= it.foilFactor ?? 1;
    if (it.influences && Object.keys(it.influences).length) f2 *= it.influencedFactor ?? 1;
    return value * f2;
  }
  const r = reasonsOf(it);
  let f = 1;
  if (r.includes("recombined")) f *= V.recombined;
  if (r.includes("elevated")) f *= Math.pow(V.elevated.perMod, elevatedCount(it));
  return value * Math.min(f, V.maxFactor);
}
function reasonFloorDivines(it) {
  let f = 0;
  if (it.rarity === "unique") {
    if (it.foil) f = Math.max(f, it.foilMinDivines ?? 0);
    if (it.influences && Object.keys(it.influences).length) f = Math.max(f, it.influencedMinDivines ?? 0);
  } else {
    if (it.comboMinDivines && isCombo(it)) f = Math.max(f, it.comboMinDivines);
    if (it.elevatedMinDivines && elevatedCount(it)) f = Math.max(f, it.elevatedMinDivines);
  }
  return f;
}
function prepareForSale(rng, it, valueDivines, maxSockets, req) {
  const F = curation.forSale;
  if (!F || it.corrupted || it.mirrored || it.identified === false || it.rarity === "gem") return false;
  let changed = false;
  const armour = F.armourSlots.includes(it.slot) || it.rarity === "unique" && /^armour\.(chest|helmet|gloves|boots|shield)/.test(it.category ?? "");
  if ((it.sockets ?? []).some((g) => g.includes("A"))) return false;
  if (maxSockets > 0 && valueDivines >= F.colouredAboveDivines) {
    const now = (it.sockets ?? []).join("");
    const want = Math.min(maxSockets, Math.max(now.length, rng.int(F.sockets[0], F.sockets[1])));
    const r = req.str + 12, g = req.dex + 12, b = req.int + 12;
    const colour = () => {
      const v = rng.next() * (r + g + b);
      return v < r ? "R" : v < r + g ? "G" : "B";
    };
    let s = now.replace(/W/g, () => colour());
    while (s.length < want) s += colour();
    if (s !== now) {
      it.sockets = [s];
      changed = true;
    }
  }
  if (armour && valueDivines >= F.armourAboveDivines) {
    const all = (it.sockets ?? []).join("");
    if (all.length > 1 && (it.sockets?.length ?? 0) > 1) {
      it.sockets = [all];
      changed = true;
    }
    if (it.quality !== void 0) {
      const q = Number(rng.weighted(Object.keys(F.quality), (k) => F.quality[k]) ?? 20);
      if (q !== it.quality) {
        it.quality = q;
        changed = true;
      }
    }
  }
  return changed;
}
function wouldList(rng, it, fairChaos) {
  if (it.rarity === "unique" || it.rarity === "gem" || it.identified === false) return true;
  const r = reasonsOf(it);
  if (isBoots(it) && it.rarity !== "normal" && !explicit(it).some(isMs) && rng.next() < (bootsExcused(r) ? curation.bootsExcusedReroll ?? 0 : curation.bootsNoMsReroll)) return false;
  if (curation.minChaos > 0 && fairChaos >= curation.minChaos && !r.length && rng.next() < curation.noReasonReroll) return false;
  return true;
}
var lerp = (rng, r) => r[0] + (r[1] - r[0]) * rng.next();
function rollCollectorValue(rng, it) {
  const V = curation.value;
  if (it.foil && it.foilFactor === void 0) {
    it.foilFactor = lerp(rng, V.foil.factor);
    it.foilMinDivines = Math.round(lerp(rng, V.foil.minDivines));
  }
  if (it.rarity === "unique" && it.influences && it.influencedFactor === void 0) {
    it.influencedFactor = lerp(rng, V.influencedUnique.factor);
    it.influencedMinDivines = Math.round(lerp(rng, V.influencedUnique.minDivines));
  }
  if (it.rarity === "rare" && it.comboMinDivines === void 0 && isCombo(it)) it.comboMinDivines = Math.round(lerp(rng, V.combo.minDivines));
  const el = elevatedCount(it);
  if (el && it.rarity === "rare") it.elevatedMinDivines = Math.round(lerp(rng, V.elevated.minDivines[Math.min(el, V.elevated.minDivines.length) - 1]));
}

// src/domain/valuation-c2r.ts
import { readFileSync as readFileSync11 } from "node:fs";
import { join as join12 } from "node:path";

// src/domain/faustus.ts
import { existsSync as existsSync3, readFileSync as readFileSync10 } from "node:fs";
import { join as join11 } from "node:path";
var file3 = join11(DATA_DIR, "ninja", "allflame-exchange.json");
var exchangeData = existsSync3(file3) ? JSON.parse(readFileSync10(file3, "utf8")) : null;
var LAUNCH_PREMIUM = supply.launch.premium;
var LAUNCH_DAYS = supply.launch.days;
var clampDay2 = (d, data) => Math.max(0, Math.min(d, data.days - 1));
var filled = /* @__PURE__ */ new WeakMap();
function filledSeries(series) {
  let s = filled.get(series);
  if (s) return s;
  const first = series.find((v) => v != null && v > 0);
  if (first == null) return null;
  let last = first;
  s = series.map((v) => v != null && v > 0 ? last = v : last);
  filled.set(series, s);
  return s;
}
function at(series, day) {
  const lo = Math.floor(day), hi = Math.min(lo + 1, series.length - 1), f = day - lo;
  return f === 0 ? series[lo] : Math.exp(Math.log(series[lo]) * (1 - f) + Math.log(series[hi]) * f);
}
function ninjaExchangeChaos(item, day, data = exchangeData) {
  if (!data) return null;
  const series = filledSeries(item.price);
  return series ? at(series, clampDay2(day, data)) : null;
}

// src/domain/valuation-c2r.ts
var DB = JSON.parse(readFileSync11(join12(DATA_DIR, "items", "craft-db.json"), "utf8"));
var LX_STEPS = ["fossils", "veiledChaos", "harvestAugmentAfterMetamod", "harvestReforgeAfterLock", "eldritchSides", "awakenerOrb"];
var LX = Object.fromEntries(LX_STEPS.map((k) => [k, valuation.c2r?.localExile?.[k] ?? true]));
var LX_SURCHARGE = valuation.c2r?.unplayableSurcharge ?? 1.5;
var FRACTURE = { marketFactor: 1.8, ...valuation.c2r?.fracture };
var CLUSTER = { altSide: 0.75, wrongPassives: 0.25, regularFactor: 0.2, searchW: 0.8, ...valuation.c2r?.cluster };
var BUILD = { enabled: true, exp: 0.5, min: 0.6, max: 1.4, ...valuation.c2r?.buildDemand };
var SLOT_BUYERS = { enabled: true, exp: 0.35, refShare: 0.5, ...valuation.c2r?.slotBuyers };
function slotBuyersOf(slot) {
  const items = buildDemand.slots[slot]?.items;
  if (!SLOT_BUYERS.enabled || !items) return null;
  const share = items / buildDemand.builds / (slot === "ring" ? 2 : 1);
  return { share, mult: Math.min(1, Math.pow(share / SLOT_BUYERS.refShare, SLOT_BUYERS.exp)) };
}
var CEIL = { enabled: true, goodUtility: 0.4, goodTier: 4, goodShare: 0.5, ceilingDiv: [0.3, 1, 1, 5], ...valuation.c2r?.tierCeiling };
var goodTierOf = (tierCount) => Math.min(CEIL.goodTier, Math.max(1, Math.ceil(tierCount * CEIL.goodShare)));
var PAYOFF = { premium: [1.2, 1.28, 1.35], kneeDiv: 12, exp: 0.75, maxLift: 1.25, fadeDiv: [40, 200], minSearchShare: 0.6, ...valuation.c2r?.payoff };
var LXF = Object.fromEntries(LX_STEPS.map((k) => [k, LX[k] ? 1 : LX_SURCHARGE]));
var LX_MARKERS = {
  fossils: ["Fossil ("],
  veiledChaos: ["Veiled"],
  harvestAugmentAfterMetamod: ["Harvest Aug ", "-> Aug ", "+ Aug ", "Aug 3rd"],
  harvestReforgeAfterLock: ["Lock 2d + Harvest Reforge ", "Lock 2d + Reforge "],
  eldritchSides: ["Eldritch Exalt", "Eldritch Chaos", "Eldritch 3-Mod", "Eldritch ["],
  awakenerOrb: ["Awakener's Orb"]
};
function offLocalExileSteps(pathName) {
  return LX_STEPS.filter((k) => !LX[k] && LX_MARKERS[k].some((m) => pathName.includes(m)));
}
var exchangeByName = /* @__PURE__ */ new Map();
for (const it of Object.values(exchangeData?.items ?? {})) if (!exchangeByName.has(it.name)) exchangeByName.set(it.name, it);
var pricesDay = Number.NaN;
var pricesOfDay = /* @__PURE__ */ new Map();
function priceOf(def, day) {
  if (!def) return 1;
  if (day !== pricesDay) {
    pricesDay = day;
    pricesOfDay.clear();
  }
  let p = pricesOfDay.get(def);
  if (p === void 0) {
    const it = exchangeByName.get(def.name);
    p = it && ninjaExchangeChaos(it, day) || 1;
    pricesOfDay.set(def, p);
  }
  return p;
}
function curPrice(key, day) {
  return priceOf(DB.currencies[key], day);
}
function weaponEssenceSlot(category, slot) {
  if (slot !== "weapon") return slot;
  const c = category ?? "";
  if (c === "weapon.bow") return "weapon.bow";
  if (c === "weapon.wand") return "weapon.wand";
  if (c === "weapon.claw") return "weapon.claw";
  if (c.includes("dagger")) return "weapon.dagger";
  if (c.includes("sceptre")) return "weapon.sceptre";
  if (c.includes("two") || c.includes("staff")) return "weapon.2h";
  return "weapon.1h";
}
var combinedPoolCache = /* @__PURE__ */ new Map();
function getCombinedPool(base, ilvl, influences) {
  if (!base) {
    const empty = { entries: [], totalWeight: 0, famTotal: /* @__PURE__ */ new Map() };
    return { pre: empty, suf: empty, all: [], infModIds: /* @__PURE__ */ new Set() };
  }
  const canonIlvl = Math.max(86, ilvl);
  const infKeys = influences ? Object.keys(influences).sort() : [];
  const cacheKey = `${base.pool}|${canonIlvl}|${infKeys.join(",")}`;
  const hit = combinedPoolCache.get(cacheKey);
  if (hit) return hit;
  const all = [];
  const seen = /* @__PURE__ */ new Set();
  const infModIds = /* @__PURE__ */ new Set();
  const addPool = (day, isInf) => {
    if (!day) return;
    const list = poolOf(day, canonIlvl);
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e.weight <= 0) continue;
      if (isInf) infModIds.add(e.def.id);
      if (seen.has(e.def.id)) continue;
      seen.add(e.def.id);
      all.push(e);
    }
  };
  addPool(base.pool, false);
  for (const inf of infKeys) addPool(base.influence?.[inf], true);
  const preEntries = [];
  const sufEntries = [];
  let preTotal = 0, sufTotal = 0;
  const preFam = /* @__PURE__ */ new Map();
  const sufFam = /* @__PURE__ */ new Map();
  for (let i = 0; i < all.length; i++) {
    const e = all[i];
    const f = e.def.families[0];
    if (e.def.generation === 1) {
      preEntries.push(e);
      preTotal += e.weight;
      if (f !== void 0) preFam.set(f, (preFam.get(f) ?? 0) + e.weight);
    } else if (e.def.generation === 2) {
      sufEntries.push(e);
      sufTotal += e.weight;
      if (f !== void 0) sufFam.set(f, (sufFam.get(f) ?? 0) + e.weight);
    }
  }
  const built = {
    pre: { entries: preEntries, totalWeight: preTotal, famTotal: preFam },
    suf: { entries: sufEntries, totalWeight: sufTotal, famTotal: sufFam },
    all,
    infModIds
  };
  combinedPoolCache.set(cacheKey, built);
  return built;
}
var ELE_RES_STATS = /* @__PURE__ */ new Set([
  "base_fire_damage_resistance_%",
  "base_cold_damage_resistance_%",
  "base_lightning_damage_resistance_%"
]);
var JEWEL_POOLABLE_CLASSES = /* @__PURE__ */ new Set([
  "res_ele",
  "res_all",
  "attr",
  "attack_dmg_global",
  "spell_ele_dmg",
  "speed_global",
  "crit_chance_global",
  "crit_multi_global",
  "minion_dmg",
  "minion_def",
  "es_global",
  "armour_evasion",
  "mana_flat"
]);
function sameStatSignature(a, bIds) {
  if (a.stats.length !== bIds.length) return false;
  for (let i = 0; i < a.stats.length; i++) {
    if (!bIds.includes(a.stats[i].id)) return false;
  }
  return true;
}
function entryMaxVal(def) {
  const s = def.stats[0];
  return s ? Math.max(Math.abs(s.min), Math.abs(s.max)) : 0;
}
var FOSSIL_RULES = /* @__PURE__ */ new Map();
Object.values(DB.fossils).forEach((f, idx) => FOSSIL_RULES.set(f, { idx, rules: Object.entries(f.tagMultipliers).map(([k, v]) => [k.split("+"), v]) }));
var fossilMultTable = /* @__PURE__ */ new WeakMap();
function singleFossilMultiplier(tags, rules) {
  let mult = 1;
  for (let r = 0; r < rules.length; r++) {
    const [parts, factor] = rules[r];
    if (parts.every((p) => tags.includes(p))) mult *= factor;
    if (mult === 0) return 0;
  }
  return mult;
}
function fossilModMultiplier(def, fossils) {
  let table = fossilMultTable.get(def);
  if (!table) {
    table = new Float64Array(FOSSIL_RULES.size);
    const tags = def.tags ?? [];
    for (const { idx, rules } of FOSSIL_RULES.values()) table[idx] = singleFossilMultiplier(tags, rules);
    fossilMultTable.set(def, table);
  }
  let mult = 1;
  for (let i = 0; i < fossils.length; i++) {
    const fr = FOSSIL_RULES.get(fossils[i]);
    mult *= fr ? table[fr.idx] : singleFossilMultiplier(def.tags ?? [], Object.entries(fossils[i].tagMultipliers).map(([k, v]) => [k.split("+"), v]));
    if (mult === 0) return 0;
  }
  return mult;
}
function sideHitProbability(side, targets, slotsDrawn, fossils = [], allowEleResSwap = true, isJewel = false) {
  if (targets.length === 0) return { prob: 1, swapCost: 0 };
  if (Math.ceil(slotsDrawn - 1e-9) < targets.length || side.entries.length === 0) return { prob: 0, swapCost: 0 };
  const hasSanctified = fossils.some((f) => f.special === "higher_tier_bias");
  const useFossil = fossils.length > 0;
  let totalW = 0;
  const targetW = new Float64Array(targets.length);
  const targetFamW = new Float64Array(targets.length);
  const usedEleResCount = targets.filter((t) => t.statIds.length === 1 && ELE_RES_STATS.has(t.statIds[0])).length;
  const canSwapEleRes = allowEleResSwap && usedEleResCount > 0 && usedEleResCount < 3;
  for (let i = 0; i < side.entries.length; i++) {
    const e = side.entries[i];
    let w = useFossil ? e.weight * fossilModMultiplier(e.def, fossils) : e.weight;
    if (w <= 0) continue;
    if (hasSanctified) {
      const et = e.tier ?? e.def.tier ?? 5;
      w *= et === 1 ? 1.75 : et === 2 ? 1.35 : et === 3 ? 1.05 : 0.85;
    }
    totalW += w;
    const eFam = e.def.families[0];
    const eMax = entryMaxVal(e.def);
    const eTier = e.tier ?? e.def.tier ?? 99;
    const eProf = isJewel ? getModProfile(e.def.id) : void 0;
    for (let j = 0; j < targets.length; j++) {
      const t = targets[j];
      if (eFam !== void 0 && t.families.includes(eFam)) {
        targetFamW[j] += w;
        if (sameStatSignature(e.def, t.statIds) && (eMax >= t.maxStatValue - 1e-6 || eTier <= t.tier)) {
          targetW[j] += w;
        }
      } else if (canSwapEleRes && t.statIds.length === 1 && ELE_RES_STATS.has(t.statIds[0]) && e.def.stats.length === 1 && ELE_RES_STATS.has(e.def.stats[0].id) && eMax >= t.maxStatValue - 1e-6) {
        targetW[j] += w * ((3 - usedEleResCount) / 2);
      } else if (isJewel && eProf && JEWEL_POOLABLE_CLASSES.has(t.primaryClass) && eProf.primaryClass === t.primaryClass && eTier <= t.tier) {
        targetW[j] += w * 0.45;
      }
    }
  }
  if (totalW <= 0) return { prob: 0, swapCost: 0 };
  for (let j = 0; j < targets.length; j++) {
    if (targetW[j] <= 0) {
      if (useFossil) return { prob: 0, swapCost: 0 };
      targetW[j] = totalW * Math.max(15e-4, targets[j].pSingle || 2e-3);
      targetFamW[j] = targetW[j] * 2;
    }
  }
  const swapCost = canSwapEleRes ? 12 * usedEleResCount : 0;
  const order = targets.map((_, idx) => idx).sort((a, b) => targetW[a] - targetW[b]);
  const r = targets.length;
  if (r === 1) {
    const p1 = Math.min(1, targetW[0] / totalW);
    const prob = 1 - Math.pow(1 - p1, Math.max(0.5, slotsDrawn));
    return { prob: Math.min(0.999, prob), swapCost };
  }
  if (r === 2) {
    const a = order[0], b = order[1];
    const remW2 = Math.max(targetW[b], totalW - targetFamW[a]);
    const orderedPairs = Math.max(0.4, slotsDrawn * Math.max(0.25, slotsDrawn - 1));
    const p2 = orderedPairs * (targetW[a] / totalW) * (targetW[b] / remW2);
    return { prob: Math.min(0.99, p2), swapCost };
  }
  let p = slotsDrawn >= r - 0.05 ? 1 : Math.max(0.18, (slotsDrawn - (r - 1.2)) * 0.65);
  let remW = totalW;
  const fact = r === 3 ? 6 : 24;
  p *= fact;
  for (let k = 0; k < r; k++) {
    const idx = order[k];
    const denom = Math.max(targetW[idx], remW);
    p *= targetW[idx] / denom;
    remW = Math.max(1, remW - targetFamW[idx]);
  }
  return { prob: Math.min(0.95, p), swapCost };
}
function harvestGuaranteedProb(side, target, harvestTag, allowEleResSwap = true) {
  let tagTotalW = 0;
  let hitW = 0;
  const isEleRes = target.statIds.length === 1 && ELE_RES_STATS.has(target.statIds[0]);
  for (let i = 0; i < side.entries.length; i++) {
    const e = side.entries[i];
    if (!e.def.tags?.includes(harvestTag)) continue;
    tagTotalW += e.weight;
    const eFam = e.def.families[0];
    const eMax = entryMaxVal(e.def);
    const eTier = e.tier ?? e.def.tier ?? 99;
    if (eFam !== void 0 && target.families.includes(eFam) && sameStatSignature(e.def, target.statIds) && (eMax >= target.maxStatValue - 1e-6 || eTier <= target.tier)) {
      hitW += e.weight;
    } else if (allowEleResSwap && isEleRes && e.def.stats.length === 1 && ELE_RES_STATS.has(e.def.stats[0].id) && eMax >= target.maxStatValue - 1e-6) {
      hitW += e.weight;
    }
  }
  return tagTotalW > 0 ? hitW / tagTotalW : 0;
}
function harvestReforgeFullPoolProb(pool, target, harvestTag) {
  let tagTotalW = 0;
  let hitW = 0;
  for (let i = 0; i < pool.all.length; i++) {
    const e = pool.all[i];
    if (!e.def.tags?.includes(harvestTag)) continue;
    tagTotalW += e.weight;
    const eFam = e.def.families[0];
    const eMax = entryMaxVal(e.def);
    const eTier = e.tier ?? e.def.tier ?? 99;
    if (eFam !== void 0 && target.families.includes(eFam) && sameStatSignature(e.def, target.statIds) && (eMax >= target.maxStatValue - 1e-6 || eTier <= target.tier)) {
      hitW += e.weight;
    }
  }
  return tagTotalW > 0 ? hitW / tagTotalW : 0;
}
var ALL_FOSSILS = Object.entries(DB.fossils);
var ALL_ESSENCES = Object.entries(DB.essences);
var HARVEST_ENTRIES = Object.entries(DB.harvest);
function findMatchingEssences(targets, essSlot, day) {
  const hits = [];
  for (let i = 0; i < ALL_ESSENCES.length; i++) {
    const [eName, eDef] = ALL_ESSENCES[i];
    const eff = eDef.bySlot[essSlot];
    if (!eff) continue;
    for (let j = 0; j < targets.length; j++) {
      const t = targets[j];
      if (t.kind !== eff.kind) continue;
      if (t.statIds.some((s) => eff.statIds.includes(s))) {
        hits.push({ name: eName, price: priceOf(eDef, day), targetIdx: j });
      }
    }
  }
  return hits;
}
function solveDirectSpam(pool, preT, sufT, essSlot, day, preSlotsAvg = 2.35, sufSlotsAvg = 2.35, benchFee = 0, isJewel = false) {
  const quotes = [];
  const nPre = preT.length, nSuf = sufT.length, nTot = nPre + nSuf;
  if (nTot === 0) return [{ name: "Bench Only", costChaos: benchFee, detail: "Bench craft only" }];
  const pChaos = curPrice("chaos", day);
  const pAlt = curPrice("alt", day);
  const pAug = curPrice("aug", day);
  const pRegal = curPrice("regal", day);
  const pScour = curPrice("scour", day);
  const pRes1 = curPrice("res1", day);
  const pRes2 = curPrice("res2", day);
  const altClickCost = pAlt + 0.45 * pAug + 0.05;
  if (nPre <= 1 && nSuf <= 1) {
    const rPre = sideHitProbability(pool.pre, preT, 1, [], true, isJewel);
    const rSuf = sideHitProbability(pool.suf, sufT, 1, [], true, isJewel);
    if (rPre.prob > 0 && rSuf.prob > 0) {
      let tries = 0;
      if (nPre === 1 && nSuf === 0) tries = 1 / (rPre.prob * 0.72);
      else if (nPre === 0 && nSuf === 1) tries = 1 / (rSuf.prob * 0.72);
      else tries = 1 / (rPre.prob * rSuf.prob * 0.85);
      quotes.push({
        name: "Alt+Aug+Regal",
        costChaos: tries * altClickCost + pRegal + benchFee + rPre.swapCost + rSuf.swapCost,
        detail: `~${Math.round(tries)} Alts + Regal${benchFee ? " + Bench" : ""}`
      });
    }
  } else if (nTot === 2 && (nPre === 2 || nSuf === 2)) {
    const side = nPre === 2 ? pool.pre : pool.suf;
    const pair = nPre === 2 ? preT : sufT;
    const r0 = sideHitProbability(side, [pair[0]], 1, [], true, isJewel);
    const r1 = sideHitProbability(side, [pair[1]], 1, [], true, isJewel);
    if (r0.prob > 0 && r1.prob > 0) {
      const pHard = Math.min(r0.prob, r1.prob);
      const pEasy = Math.max(r0.prob, r1.prob);
      const altToHitHard = 1 / (pHard * 0.72) * altClickCost;
      const triesRegal = 1 / Math.max(1e-7, 0.5 * pEasy);
      quotes.push({
        name: "Alt+Regal Loop",
        costChaos: triesRegal * (altToHitHard + pRegal + pScour) + benchFee + r0.swapCost + r1.swapCost,
        detail: `~${Math.round(triesRegal)}x (Alt+Regal+Scour)${benchFee ? " + Bench" : ""}`
      });
    }
  }
  {
    const rPre = sideHitProbability(pool.pre, preT, preSlotsAvg, [], true, isJewel);
    const rSuf = sideHitProbability(pool.suf, sufT, sufSlotsAvg, [], true, isJewel);
    const pBoth = rPre.prob * rSuf.prob;
    if (pBoth > 0) {
      const tries = 1 / pBoth;
      quotes.push({
        name: "Chaos Spam",
        costChaos: tries * pChaos + benchFee + rPre.swapCost + rSuf.swapCost,
        detail: `~${Math.round(tries)} Chaos${benchFee ? " + Bench" : ""}`
      });
    }
  }
  const allTargets = [...preT, ...sufT];
  const essMatches = isJewel ? [] : findMatchingEssences(allTargets, essSlot, day);
  let bestEss = null;
  for (let i = 0; i < essMatches.length; i++) {
    const em = essMatches[i];
    const chosen = allTargets[em.targetIdx];
    const remPre = chosen.kind === "prefix" ? preT.filter((x) => x !== chosen) : preT;
    const remSuf = chosen.kind === "suffix" ? sufT.filter((x) => x !== chosen) : sufT;
    const kPre = chosen.kind === "prefix" ? Math.max(0.8, preSlotsAvg - 0.9) : preSlotsAvg;
    const kSuf = chosen.kind === "suffix" ? Math.max(0.8, sufSlotsAvg - 0.9) : sufSlotsAvg;
    const rPre = sideHitProbability(pool.pre, remPre, kPre, [], true, isJewel);
    const rSuf = sideHitProbability(pool.suf, remSuf, kSuf, [], true, isJewel);
    const pBoth = rPre.prob * rSuf.prob;
    if (pBoth <= 0) continue;
    const tries = Math.max(1, 1 / pBoth);
    const cost = tries * em.price + benchFee + rPre.swapCost + rSuf.swapCost;
    if (!bestEss || cost < bestEss.costChaos) {
      bestEss = {
        name: `Essence (${em.name})`,
        costChaos: cost,
        detail: `~${Math.round(tries)}x Deafening ${em.name} (${em.price.toFixed(1)}c)${benchFee ? " + Bench" : ""}`
      };
    }
  }
  if (bestEss) quotes.push(bestEss);
  const usefulFossils = [];
  for (let i = 0; i < ALL_FOSSILS.length; i++) {
    const [fName, fDef] = ALL_FOSSILS[i];
    if (fDef.special === "abyss_socket" || fDef.special === "corrupted_essence_mod" || fName === "Opulent") continue;
    let blocksTarget = false, boostsTarget = false;
    for (let j = 0; j < allTargets.length; j++) {
      const def = catalogMods.get(allTargets[j].id);
      if (!def) continue;
      const m = fossilModMultiplier(def, [fDef]);
      if (m === 0) {
        blocksTarget = true;
        break;
      }
      if (m > 1) boostsTarget = true;
    }
    if (blocksTarget) continue;
    const hasBlock = Object.values(fDef.tagMultipliers).some((v) => v === 0 || v < 0.5);
    if (boostsTarget || fDef.special === "higher_tier_bias" || hasBlock && nTot >= 2) {
      usefulFossils.push([fName, fDef]);
    }
  }
  usefulFossils.sort((a, b) => priceOf(a[1], day) - priceOf(b[1], day));
  const candFossils = usefulFossils.slice(0, 6);
  let bestFossil = null;
  for (let i = 0; i < candFossils.length; i++) {
    const [fName, fDef] = candFossils[i];
    const rPre = sideHitProbability(pool.pre, preT, preSlotsAvg, [fDef], true, isJewel);
    const rSuf = sideHitProbability(pool.suf, sufT, sufSlotsAvg, [fDef], true, isJewel);
    const pBoth = rPre.prob * rSuf.prob;
    if (pBoth <= 0) continue;
    const tries = Math.max(1, 1 / pBoth);
    const perTry = pRes1 + priceOf(fDef, day);
    const cost = tries * perTry + benchFee + rPre.swapCost + rSuf.swapCost;
    if (!bestFossil || cost < bestFossil.costChaos) {
      bestFossil = {
        name: `Fossil (${fName})`,
        costChaos: cost,
        detail: `~${Math.round(tries)}x ${fName} (${perTry.toFixed(1)}c/try)${benchFee ? " + Bench" : ""}`
      };
    }
  }
  if (nTot >= 2) {
    for (let i = 0; i < candFossils.length; i++) {
      for (let j = i + 1; j < candFossils.length; j++) {
        const [n1, f1] = candFossils[i], [n2, f2] = candFossils[j];
        const rPre = sideHitProbability(pool.pre, preT, preSlotsAvg, [f1, f2], true, isJewel);
        const rSuf = sideHitProbability(pool.suf, sufT, sufSlotsAvg, [f1, f2], true, isJewel);
        const pBoth = rPre.prob * rSuf.prob;
        if (pBoth <= 0) continue;
        const tries = Math.max(1, 1 / pBoth);
        const perTry = pRes2 + priceOf(f1, day) + priceOf(f2, day);
        const cost = tries * perTry + benchFee + rPre.swapCost + rSuf.swapCost;
        if (!bestFossil || cost < bestFossil.costChaos) {
          bestFossil = {
            name: `Fossil (${n1}+${n2})`,
            costChaos: cost,
            detail: `~${Math.round(tries)}x ${n1}+${n2} (${perTry.toFixed(1)}c/try)${benchFee ? " + Bench" : ""}`
          };
        }
      }
    }
  }
  if (bestFossil) quotes.push({ ...bestFossil, costChaos: bestFossil.costChaos * LXF.fossils });
  let bestHarvest = null;
  for (let i = 0; i < HARVEST_ENTRIES.length; i++) {
    const [hTag, hDef] = HARVEST_ENTRIES[i];
    const matching = allTargets.filter((t) => t.tags.includes(hTag));
    if (!matching.length) continue;
    const perTry = hDef.reforgeCost * curPrice(hDef.color, day);
    for (let j = 0; j < matching.length; j++) {
      const chosen = matching[j];
      const pGuar = harvestReforgeFullPoolProb(pool, chosen, hTag);
      if (pGuar <= 0) continue;
      const remPre = chosen.kind === "prefix" ? preT.filter((x) => x !== chosen) : preT;
      const remSuf = chosen.kind === "suffix" ? sufT.filter((x) => x !== chosen) : sufT;
      const kPre = chosen.kind === "prefix" ? Math.max(0.8, preSlotsAvg - 0.9) : preSlotsAvg;
      const kSuf = chosen.kind === "suffix" ? Math.max(0.8, sufSlotsAvg - 0.9) : sufSlotsAvg;
      const rPre = sideHitProbability(pool.pre, remPre, kPre, [], true, isJewel);
      const rSuf = sideHitProbability(pool.suf, remSuf, kSuf, [], true, isJewel);
      const pBoth = pGuar * rPre.prob * rSuf.prob;
      if (pBoth <= 0) continue;
      const tries = Math.max(1, 1 / pBoth);
      const cost = tries * perTry + benchFee + rPre.swapCost + rSuf.swapCost;
      if (!bestHarvest || cost < bestHarvest.costChaos) {
        bestHarvest = {
          name: `Harvest Reforge (${hTag})`,
          costChaos: cost,
          detail: `~${Math.round(tries)}x Reforge ${hTag} (${perTry.toFixed(1)}c/try)${benchFee ? " + Bench" : ""}`
        };
      }
    }
  }
  if (bestHarvest) quotes.push(bestHarvest);
  return quotes;
}
function solvePlus2GemCraft(pool, preT, sufT, day, divChaos, benchFee) {
  const allGem = preT.find((t) => t.primaryClass === "gem_spell_global");
  const typedGem = preT.find((t) => t.primaryClass === "gem_typed");
  if (!allGem || !typedGem) return null;
  const elemTag = ["fire", "cold", "lightning", "chaos", "physical"].find((tg) => typedGem.tags.includes(tg));
  if (!elemTag) return null;
  const hDef = DB.harvest[elemTag];
  if (!hDef) return null;
  const pAltClick = curPrice("alt", day) + 0.45 * curPrice("aug", day) + 0.05;
  const pSacred = curPrice("lfSacred", day);
  const costAllGem = 1 / Math.max(1e-4, allGem.pSingle * 0.72) * pAltClick + 1.5 * divChaos;
  const augCost = 1 * divChaos + hDef.augmentCost * curPrice(hDef.color, day) + hDef.augmentSacred * pSacred;
  const costPlus2Prefixes = costAllGem + augCost * 1.45;
  const remPre = preT.filter((t) => t !== allGem && t !== typedGem);
  let remPreCost = 0;
  if (remPre.length === 1) {
    const pHit = sideHitProbability(pool.pre, remPre, 1).prob;
    remPreCost = Math.min(25 * divChaos, 2 * divChaos + (pHit > 0 ? Math.min(18 * divChaos, (2 * divChaos + curPrice("veiledChaos", day)) / Math.max(0.08, pHit * 4)) : 4 * divChaos));
  }
  let sufCost = benchFee;
  if (sufT.length === 1) {
    const sf = solveMetamodFinishSide(pool.suf, sufT, day, divChaos, benchFee);
    sufCost = sf ? sf.costChaos : 4 * divChaos;
  } else if (sufT.length >= 2) {
    const sf = solveMetamodFinishSide(pool.suf, sufT, day, divChaos, benchFee);
    const multimodAlt = 2 * divChaos + (solveMetamodFinishSide(pool.suf, [sufT[0]], day, divChaos, 4)?.costChaos ?? 5 * divChaos);
    sufCost = Math.min(sf?.costChaos ?? Infinity, multimodAlt * 1.45);
  }
  const total = (costPlus2Prefixes + remPreCost + sufCost) * LXF.harvestAugmentAfterMetamod;
  return {
    name: `Deterministic +2 Gem (Alt + Cannot Roll Attack + Aug ${elemTag})`,
    costChaos: total,
    detail: `+2 Pre(${Math.round(costPlus2Prefixes + remPreCost)}c) + Suf(${Math.round(sufCost)}c)`
  };
}
function solveMetamodFinishSide(side, remMods, day, divChaos, benchFee = 0) {
  if (remMods.length === 0) return { name: "Side Done", costChaos: benchFee, detail: benchFee ? "Bench finish" : "Open" };
  const metaCost = 2 * divChaos;
  const pVeiledChaos = curPrice("veiledChaos", day);
  const pSacred = curPrice("lfSacred", day);
  const pExalt = curPrice("exalt", day);
  const bestSideHarvest = (m) => {
    let best = null;
    for (const [hTag, hDef] of HARVEST_ENTRIES) {
      if (!m.tags.includes(hTag)) continue;
      const pHit = harvestGuaranteedProb(side, m, hTag);
      if (pHit <= 0) continue;
      const refCost = (metaCost + hDef.reforgeCost * curPrice(hDef.color, day)) * LXF.harvestReforgeAfterLock;
      const refEv = refCost / pHit * 1.15;
      if (!best || refEv < best.ev) best = { costPerTry: refCost, pHit, tag: hTag, isAug: false, ev: refEv };
      const augCost = (metaCost + hDef.augmentCost * curPrice(hDef.color, day) + hDef.augmentSacred * pSacred) * LXF.harvestAugmentAfterMetamod;
      const augEv = augCost / pHit;
      if (augEv < best.ev) best = { costPerTry: augCost, pHit, tag: hTag, isAug: true, ev: augEv };
    }
    return best;
  };
  if (remMods.length === 1) {
    const m = remMods[0];
    let best = null;
    const hv = bestSideHarvest(m);
    if (hv) {
      const tries = Math.max(1, 1 / hv.pHit);
      best = {
        name: `Lock 2d + Harvest ${hv.isAug ? "Aug" : "Reforge"} ${hv.tag}`,
        costChaos: tries * hv.costPerTry * (hv.isAug ? 1 : 1.12) + benchFee,
        detail: `~${tries.toFixed(1)}x (2d + ${hv.isAug ? "Aug" : "Reforge"} ${hv.tag})`
      };
    }
    const rPlain = sideHitProbability(side, [m], 1.8);
    if (rPlain.prob > 0) {
      const tries = Math.max(1, 1 / rPlain.prob);
      const cost = tries * (metaCost + pVeiledChaos) * LXF.veiledChaos + benchFee + rPlain.swapCost;
      if (!best || cost < best.costChaos) {
        best = { name: "Lock 2d + Veiled Chaos", costChaos: cost, detail: `~${tries.toFixed(1)}x (2d + Veiled)` };
      }
      if (rPlain.prob >= 0.02 || !LX.veiledChaos) {
        const cEx = tries * (metaCost + 1.6 * pExalt) + benchFee + rPlain.swapCost;
        if (!best || cEx < best.costChaos) {
          best = { name: "Lock 2d + Exalt Slam", costChaos: cEx, detail: `~${tries.toFixed(1)}x (2d + Exalt)` };
        }
      }
    }
    return best;
  }
  if (remMods.length === 2) {
    let best = null;
    for (let idx = 0; idx < 2; idx++) {
      const mFirst = remMods[idx], mSecond = remMods[1 - idx];
      for (const [hTag, hDef] of HARVEST_ENTRIES) {
        if (!mFirst.tags.includes(hTag)) continue;
        const p1 = harvestGuaranteedProb(side, mFirst, hTag);
        const r2 = sideHitProbability(side, [mSecond], 1.15);
        const pBoth = p1 * r2.prob;
        if (pBoth <= 0) continue;
        const tries = Math.max(1, 1 / pBoth);
        const perTry = (metaCost + hDef.reforgeCost * curPrice(hDef.color, day)) * LXF.harvestReforgeAfterLock;
        const cost = tries * perTry * 1.15 + benchFee + r2.swapCost;
        if (!best || cost < best.costChaos) {
          best = { name: `Lock 2d + Reforge ${hTag} (2 mods)`, costChaos: cost, detail: `~${tries.toFixed(1)}x (2d + Reforge ${hTag})` };
        }
      }
    }
    for (let idx = 0; idx < 2; idx++) {
      const mFirst = remMods[idx], mSecond = remMods[1 - idx];
      const h1 = bestSideHarvest(mFirst);
      const h2 = bestSideHarvest(mSecond);
      if (h1 && h2) {
        const c1 = 1 / h1.pHit * h1.costPerTry;
        const augDef = DB.harvest[h2.tag];
        const augPerTry = (metaCost + augDef.augmentCost * curPrice(augDef.color, day) + augDef.augmentSacred * pSacred) * LXF.harvestAugmentAfterMetamod;
        const pAugWin = h2.pHit * 0.5;
        const total = (c1 + augPerTry) / Math.max(1e-6, pAugWin) + benchFee;
        if (!best || total < best.costChaos) {
          best = { name: `Lock 2d + Reforge ${h1.tag} -> Aug ${h2.tag}`, costChaos: total, detail: `Reforge ${h1.tag} + 2d Aug ${h2.tag}` };
        }
      }
    }
    const rBoth = sideHitProbability(side, remMods, 2);
    if (rBoth.prob > 0) {
      const tries = Math.max(1, 1 / rBoth.prob);
      const cVeiled = tries * (metaCost + pVeiledChaos) * LXF.veiledChaos + benchFee + rBoth.swapCost;
      if (!best || cVeiled < best.costChaos) {
        best = { name: "Lock 2d + Veiled/Reforge", costChaos: cVeiled, detail: `~${tries.toFixed(1)}x (2d + Veiled)` };
      }
      const cSlam = tries * (metaCost + curPrice("scour", day) + 2 * pExalt) + benchFee + rBoth.swapCost;
      if (cSlam < best.costChaos) {
        best = { name: "Lock 2d + Scour + 2 Exalts", costChaos: cSlam, detail: `~${tries.toFixed(1)}x (2d + Scour + 2 Exalts)` };
      }
    }
    return best;
  }
  let best3 = null;
  const capRem = remMods.slice(0, 3);
  for (let dropIdx = 0; dropIdx < capRem.length; dropIdx++) {
    const lastMod = capRem[dropIdx];
    const pair = capRem.filter((_, k) => k !== dropIdx);
    const step1 = solveMetamodFinishSide(side, pair, day, divChaos, 0);
    if (!step1) continue;
    const rLast = sideHitProbability(side, [lastMod], 1);
    const hLast = bestSideHarvest(lastMod);
    let step2Cost = Infinity, step2Name = "Exalt";
    if (hLast) {
      const augDef = DB.harvest[hLast.tag];
      const augPerTry = (metaCost + augDef.augmentCost * curPrice(augDef.color, day) + augDef.augmentSacred * pSacred) * LXF.harvestAugmentAfterMetamod;
      step2Cost = (step1.costChaos * 0.67 + augPerTry) / Math.max(1e-6, hLast.pHit * 0.33);
      step2Name = "Aug";
    }
    if (rLast.prob > 0) {
      const ex = (step1.costChaos + pExalt) / Math.max(1e-6, rLast.prob);
      if (ex < step2Cost) {
        step2Cost = ex;
        step2Name = "Exalt";
      }
    }
    let extra4 = 0;
    if (remMods.length >= 4) {
      const m4 = remMods[3];
      const h4 = bestSideHarvest(m4);
      extra4 = h4 ? h4.costPerTry / Math.max(0.05, h4.pHit) * 2.5 : 40 * divChaos;
    }
    const total = step1.costChaos + step2Cost + extra4 + benchFee;
    if (!best3 || total < best3.costChaos) {
      best3 = { name: `Lock 2d + 2-Mod -> ${step2Name} 3rd`, costChaos: total, detail: `${step1.name} -> finish 3rd` };
    }
  }
  return best3;
}
function solveEldritchFinishSide(side, remMods, day, benchFee = 0) {
  if (remMods.length === 0) return { name: "Eldritch Done", costChaos: benchFee, detail: "Open" };
  const pEChaos = curPrice("eldritchChaos", day) * LXF.eldritchSides;
  const pEExalt = curPrice("eldritchExalt", day) * LXF.eldritchSides;
  const pEAnnul = curPrice("eldritchAnnul", day) * LXF.eldritchSides;
  if (remMods.length === 1) {
    const r = sideHitProbability(side, remMods, 1.8);
    if (r.prob <= 0) return null;
    const tries = Math.max(1, 1 / r.prob);
    const perTry = Math.min(pEChaos, pEExalt + 0.55 * pEAnnul);
    return {
      name: "Eldritch Exalt/Chaos",
      costChaos: tries * perTry + benchFee + r.swapCost,
      detail: `~${Math.round(tries)}x Eldritch (${perTry.toFixed(1)}c/try)`
    };
  }
  if (remMods.length === 2) {
    const rBoth = sideHitProbability(side, remMods, 2.2);
    let bestCost = rBoth.prob > 0 ? 1 / rBoth.prob * pEChaos + rBoth.swapCost : Infinity;
    const r0 = sideHitProbability(side, [remMods[0]], 1.8);
    const r1 = sideHitProbability(side, [remMods[1]], 1);
    if (r0.prob > 0 && r1.prob > 0) {
      const pHard = Math.min(r0.prob, r1.prob), pEasy = Math.max(r0.prob, r1.prob);
      const cHard = 1 / pHard * Math.min(pEChaos, pEExalt + 0.55 * pEAnnul);
      bestCost = Math.min(bestCost, (cHard * 0.5 + pEExalt + pEAnnul) / Math.max(1e-6, pEasy) + r0.swapCost + r1.swapCost);
    }
    if (!Number.isFinite(bestCost)) return null;
    return { name: "Eldritch Chaos+Exalt/Annul", costChaos: bestCost + benchFee, detail: `Eldritch 2 mods (${Math.round(bestCost)}c)` };
  }
  let best3Cost = Infinity;
  for (let lastIdx = 0; lastIdx < remMods.length; lastIdx++) {
    const pair = remMods.filter((_, k) => k !== lastIdx);
    const last = remMods[lastIdx];
    const r2 = solveEldritchFinishSide(side, pair, day, 0);
    const rLast = sideHitProbability(side, [last], 1);
    if (!r2 || rLast.prob <= 0) continue;
    const cost = r2.costChaos + (r2.costChaos * 0.5 + pEExalt + pEAnnul) / Math.max(1e-6, rLast.prob) + rLast.swapCost;
    if (cost < best3Cost) best3Cost = cost;
  }
  if (!Number.isFinite(best3Cost)) return null;
  return { name: "Eldritch 3-Mod Finish", costChaos: best3Cost + benchFee, detail: `Eldritch 2-mod -> Exalt/Annul 3rd` };
}
function solveKingsmarchRecombinator(pool, tPre, tSuf, essSlot, day, baseFloor, divChaos, isEldritchEligible, isJewel) {
  const nTot = tPre.length + tSuf.length;
  if (isJewel || nTot < 4) return null;
  const bestCostOf = (pList, sList) => {
    const q = solveDirectSpam(pool, pList, sList, essSlot, day, 2.2, 2.2, 0, false);
    if (!q.length) return Infinity;
    return q.sort((a, b) => a.costChaos - b.costChaos)[0].costChaos;
  };
  const sortedP = [...tPre].sort((a, b) => a.pSingle - b.pSingle);
  const sortedS = [...tSuf].sort((a, b) => a.pSingle - b.pSingle);
  let bestRecomb = null;
  for (const sideIsPre of [true, false]) {
    const hardSide = sideIsPre ? sortedP : sortedS;
    const otherSide = sideIsPre ? sortedS : sortedP;
    if (hardSide.length < 3) continue;
    const cA = sideIsPre ? bestCostOf([hardSide[0], hardSide[1]], []) : bestCostOf([], [hardSide[0], hardSide[1]]);
    const cB = sideIsPre ? bestCostOf([hardSide[0], hardSide[2]], []) : bestCostOf([], [hardSide[0], hardSide[2]]);
    if (!Number.isFinite(cA) || !Number.isFinite(cB)) continue;
    const recomb3SideCost = 3.3 * (cA + cB + 2 * baseFloor + 0.5 * divChaos);
    let otherCost = 0;
    if (otherSide.length > 0) {
      const targetPool = sideIsPre ? pool.suf : pool.pre;
      if (isEldritchEligible) {
        const el = solveEldritchFinishSide(targetPool, otherSide, day, 0);
        const cOther = el?.costChaos ?? Infinity;
        const altRecomb3Other = otherSide.length >= 3 ? 3.3 * (bestCostOf([], otherSide.slice(0, 2)) + bestCostOf([], [otherSide[0], otherSide[2]]) + 2 * baseFloor + 0.5 * divChaos) : Infinity;
        otherCost = Math.min(cOther, altRecomb3Other * 3.5);
      } else if (otherSide.length <= 2) {
        const mm = solveMetamodFinishSide(targetPool, otherSide, day, divChaos, 0);
        const cDonor2 = sideIsPre ? bestCostOf([hardSide[2]], otherSide) : bestCostOf(otherSide, [hardSide[2]]);
        const recomb5 = 6.5 * (recomb3SideCost * 0.45 + cDonor2 + 2 * baseFloor + 1.5 * divChaos);
        otherCost = Math.min(mm?.costChaos ?? Infinity, recomb5);
      } else {
        const cOtherSide = sideIsPre ? 3.3 * (bestCostOf([], [otherSide[0], otherSide[1]]) + bestCostOf([], [otherSide[0], otherSide[2]]) + 2 * baseFloor) : 3.3 * (bestCostOf([otherSide[0], otherSide[1]], []) + bestCostOf([otherSide[0], otherSide[2]], []) + 2 * baseFloor);
        otherCost = 45 * (recomb3SideCost * 0.4 + cOtherSide * 0.4 + 2 * baseFloor + 2 * divChaos);
      }
    }
    const total = recomb3SideCost + otherCost;
    if (Number.isFinite(total) && (!bestRecomb || total < bestRecomb.costChaos)) {
      bestRecomb = {
        name: `Kingsmarch Recombinator (${sideIsPre ? "3P" : "3S"} -> Finish)`,
        costChaos: total,
        detail: `Recomb ${sideIsPre ? "P" : "S"}(${Math.round(recomb3SideCost)}c) + Finish(${Math.round(otherCost)}c)`
      };
    }
  }
  if (nTot === 4 && sortedP.length === 2 && sortedS.length === 2) {
    const cA = bestCostOf([sortedP[0]], [sortedS[0]]);
    const cB = bestCostOf([sortedP[1]], [sortedS[1]]);
    const total = 4.2 * (cA + cB + 2 * baseFloor + 0.4 * divChaos);
    if (Number.isFinite(total) && (!bestRecomb || total < bestRecomb.costChaos)) {
      bestRecomb = {
        name: "Kingsmarch Recombinator (2+2 -> 4 Mod)",
        costChaos: total,
        detail: `~4.2x (A:${Math.round(cA)}c + B:${Math.round(cB)}c)`
      };
    }
  }
  return bestRecomb;
}
function checkBenchable(m, def, slot) {
  if (m.crafted) return { benchable: true, cost: 4 };
  if (slot === "jewel" || slot === "flask") return { benchable: false, cost: 0 };
  if (!def || !m.values.length) return { benchable: false, cost: 0 };
  const tierMax = Math.max(Math.abs(def.stats[0].min), Math.abs(def.stats[0].max));
  for (let i = 0; i < DB.benchCeilings.length; i++) {
    const b = DB.benchCeilings[i];
    if (!b.slots.includes("*") && !b.slots.includes(slot)) continue;
    if (def.stats.some((s) => s.id === b.statId) && tierMax <= b.maxVal) {
      return { benchable: true, cost: b.costChaos };
    }
  }
  return { benchable: false, cost: 0 };
}
function fracturedBaseCostChaos(m, baseFloor, item, day, divChaos) {
  const pFracOrb = curPrice("fracture", day);
  const prepCost = Math.min(3 * divChaos, 1 / Math.max(1e-5, m.pSingle) * curPrice("alt", day) * 0.6);
  const selfFractureCost = 4 * (baseFloor + pFracOrb + prepCost);
  const base = baseByName.get(item.baseType);
  const isTopBase = base ? base.dropLevel >= 72 : false;
  const rarityScore = Math.max(0, -Math.log2(Math.max(1e-6, m.pSingle)));
  const tierFactor = m.tier === 1 ? 1 : m.tier === 2 ? 0.4 : 0.15;
  const utilityFactor = m.primaryTier === "chase" ? 2.2 : m.primaryTier === "core" ? 0.95 : 0.35;
  const ilvlFactor = item.ilvl >= 86 ? 1.6 : item.ilvl >= 84 ? 1.2 : item.ilvl >= 82 ? 0.85 : 0.45;
  const dropFractureMarket = baseFloor + FRACTURE.marketFactor * 18 * Math.pow(1.52, Math.max(0, rarityScore - 4)) * tierFactor * utilityFactor * ilvlFactor * (isTopBase ? 1.45 : 0.7) * (divChaos / 199);
  return Math.min(selfFractureCost, dropFractureMarket);
}
var JEWEL_WEAPON_CONDITIONS = [
  ["claw", /with Claws/i],
  ["sword", /with Swords/i],
  ["axe", /with Axes/i],
  ["dagger", /with Daggers/i],
  ["mace", /with Maces/i],
  ["wand", /with Wands/i],
  ["bow", /with Bows/i],
  ["staff", /wielding a Staff|with Staves/i],
  ["dual", /Dual Wielding/i],
  ["shield", /holding a Shield/i],
  ["twohand", /Two Handed/i],
  ["totem", /Totem/i],
  ["mine", /Mine/i],
  ["trap", /Trap/i],
  ["minion", /Minions/i]
];
function jewelConditionKey(text) {
  for (const [k, re] of JEWEL_WEAPON_CONDITIONS) {
    if (re.test(text)) return k;
  }
  return null;
}
function rollPctOf(m, def) {
  if (!def || !m.values.length) return 0.5;
  let sum2 = 0, n = 0;
  const len = Math.min(m.values.length, def.stats.length);
  for (let i = 0; i < len; i++) {
    const s = def.stats[i];
    const lo = Math.min(s.min, s.max), hi = Math.max(s.min, s.max);
    if (hi <= lo) continue;
    const f = (m.values[i] - lo) / (hi - lo);
    sum2 += f < 0 ? 0 : f > 1 ? 1 : f;
    n++;
  }
  return n > 0 ? sum2 / n : 0.5;
}
var TIER_QUAL = [1, 0.78, 0.55, 0.34, 0.18, 0.1, 0.06, 0.04, 0.02];
function tierQuality(tier, tierCount) {
  const t = Math.max(1, tier);
  if (tierCount && tierCount <= 2) return t === 1 ? 1 : 0.75;
  return TIER_QUAL[Math.min(t - 1, TIER_QUAL.length - 1)];
}
function implicitUtility(mp, archIdx) {
  if (!mp || !mp.isUseful) return 0;
  if (archIdx >= 0) return Math.max(mp.vec[archIdx] ?? 0, mp.maxUtility * 0.75);
  return mp.maxUtility;
}
var ANOINT = { factor: 0.8, ...valuation.c2r?.anoint };
var oilDef = /* @__PURE__ */ new Map();
var anointByHash = new Map(anoints.map((a) => [a.hash, a]));
var SOURCE = {
  essence: { factor: 2, ...valuation.c2r?.modSources?.essence },
  corruptedEssence: { factor: 2, ...valuation.c2r?.modSources?.corruptedEssence },
  fossil: { factor: 10, ...valuation.c2r?.modSources?.fossil },
  temple: { chaos: 80, ...valuation.c2r?.modSources?.temple },
  breach: { chaos: 150, ...valuation.c2r?.modSources?.breach }
};
var sourceOfMod = new Map(modSources.flatMap((s) => {
  const def = s.price ? { name: s.price } : void 0;
  return Object.values(s.mods).flat().map((id) => [id, { s, def }]);
}));
function sourceChaos(id, archIdx, day) {
  const x = sourceOfMod.get(id);
  if (!x) return 0;
  const c = SOURCE[x.s.kind];
  return x.def ? (c.factor ?? 1) * priceOf(x.def, day) : (c.chaos ?? 0) * implicitUtility(getModProfile(id), archIdx);
}
function anointCostChaos(hash, day) {
  const a = anointByHash.get(hash);
  return a ? oilsCostChaos(a.oils, day) : 0;
}
function oilsCostChaos(oils, day) {
  return oils.reduce((sum2, o) => {
    let d = oilDef.get(o);
    if (!d) oilDef.set(o, d = { name: o });
    return sum2 + priceOf(d, day);
  }, 0);
}
function computeImplicitsAndEnchants(item, archIdx, day, divChaos) {
  let addonChaos = 0;
  let mult = 1;
  let floorChaos = 0;
  let hasChaseImplicit = false;
  const imps = item.implicits ?? [];
  for (const m of item.mods ?? []) addonChaos += sourceChaos(m.id, archIdx, day);
  if (item.eldritch && imps.length) {
    const pConflict = curPrice("conflict", day);
    for (const imp of imps) {
      const mp = getModProfile(imp.id);
      const rank = mp?.eldritchRank ?? 0;
      if (rank < 1 || rank > 6) continue;
      const u2 = implicitUtility(mp, archIdx);
      const spec = DB.eldritchImplicitCosts[String(rank)];
      if (!spec) continue;
      const isExarch = mp?.generation === 28;
      const tierKey = (isExarch ? "ember" : "ichor") + spec.tierCurrency.charAt(0).toUpperCase() + spec.tierCurrency.slice(1);
      const currencyCost = spec.tries * curPrice(tierKey, day) + spec.conflicts * pConflict;
      const demandScale = u2 >= 0.6 ? 1 : u2 >= 0.3 ? 0.45 : 0.05;
      addonChaos += currencyCost * demandScale;
      if (rank >= 5 && u2 >= 0.55) {
        mult *= rank === 6 ? 1.25 : 1.1;
        hasChaseImplicit = true;
      }
    }
  }
  if (item.corrupted && !item.eldritch && !item.synthesised) {
    const base = baseByName.get(item.baseType);
    const nativeIds = new Set(base?.implicits ?? []);
    const corruptImps = imps.filter((m) => !nativeIds.has(m.id));
    if (!corruptImps.length) {
      mult *= 0.65;
    } else {
      let chaseCnt = 0, coreCnt = 0;
      for (const imp of corruptImps) {
        const mp = getModProfile(imp.id);
        const u2 = implicitUtility(mp, archIdx);
        const supportedBy = mp?.primaryClass === "pseudo_link_support";
        if (mp && mp.primaryTier === "chase" && u2 >= 0.72 && !supportedBy) {
          mult *= 1.65;
          chaseCnt++;
          hasChaseImplicit = true;
        } else if (u2 >= 0.5) {
          mult *= 1.22;
          coreCnt++;
        } else if (u2 >= 0.25) {
          mult *= 1.02;
        } else {
          mult *= 0.72;
        }
      }
      if (item.doubleCorrupted || corruptImps.length >= 2) {
        if (chaseCnt >= 2) mult *= 2;
        else if (chaseCnt >= 1 && coreCnt >= 1) mult *= 1.35;
        else if (coreCnt >= 2) mult *= 1.15;
      }
    }
  }
  if (item.synthesised && imps.length) {
    let goodCnt = 0;
    for (const imp of imps) {
      const mp = getModProfile(imp.id);
      const u2 = implicitUtility(mp, archIdx);
      if (mp && mp.primaryTier === "chase" && u2 >= 0.75) {
        mult *= 2.15;
        goodCnt++;
        hasChaseImplicit = true;
        floorChaos = Math.max(floorChaos, 2.5 * divChaos);
      } else if (u2 >= 0.5) {
        mult *= 1.25;
        goodCnt++;
      } else if (u2 >= 0.25) mult *= 1.06;
    }
    if (goodCnt >= 2) mult *= 1.35;
  }
  for (const enc of item.enchants ?? []) {
    if (enc.id === "JewelExpansionPassiveNodes") continue;
    if (/^GrantedPassive\d?$/.test(enc.id)) {
      addonChaos += ANOINT.factor * anointCostChaos(enc.values[0], day);
      continue;
    }
    if (enc.id.startsWith("BlightEnchantment")) continue;
    const mp = getModProfile(enc.id);
    const u2 = implicitUtility(mp, archIdx);
    if (mp && mp.primaryClass === "runesmith_heist_chase") {
      addonChaos += 10 * divChaos;
      mult *= 1.55;
      hasChaseImplicit = true;
    } else if (mp && mp.primaryTier === "chase" && u2 >= 0.7) {
      mult *= 1.45;
      hasChaseImplicit = true;
    } else if (u2 >= 0.5) mult *= 1.18;
    else if (u2 >= 0.25) mult *= 1.06;
  }
  return { addonChaos, mult, floorChaos, hasChaseImplicit };
}
function estimateClusterC2R(item, phase, day, divChaos) {
  const pn = item.enchants?.find((e) => e.id === "JewelExpansionPassiveNodes") ?? item.enchants?.[0];
  const passives = pn ? pn.values[pn.values.length - 1] : 0;
  const size = item.baseType.split(" ")[0];
  const themeLine = pn?.lines.find((l) => l.text.startsWith("Added Small Passive Skills grant: "))?.text;
  const ninjaBase = themeLine ? clusterBasePriceAt(themeLine, item.baseType, passives, phase.leagueDay) : null;
  const baseFloor = ninjaBase ?? (item.ilvl >= 84 ? 25 : 5);
  const cr = rareMatrix.craftingBases.clusterRules;
  const cCfg = rareMatrix.slots.jewel.subCategories?.cluster;
  const eff35Fam = cCfg?.effect35Family ?? 4167;
  const goodSmallFams = new Set(cCfg?.smallStatGoodFamilies ?? []);
  const metaNotableFams = new Set(cCfg?.metaNotableFamilies ?? []);
  const mods = (item.mods ?? []).filter((m) => !m.veiled);
  let has35 = false, goodSmall = 0, metaNot = 0, regNot = 0;
  for (const m of mods) {
    const def = catalogMods.get(m.id);
    if (!def) continue;
    if (def.families.includes(eff35Fam) && m.tier === 1) has35 = true;
    else if (m.id.startsWith("AfflictionNotable")) {
      if (def.families.some((f) => metaNotableFams.has(f))) metaNot++;
      else regNot++;
    } else if (m.tier <= 2 && def.families.some((f) => goodSmallFams.has(f))) goodSmall++;
  }
  const themes = baseByName.get(item.baseType)?.cluster?.themes ?? [];
  const lines = new Set(pn?.lines.map((l) => l.text) ?? []);
  const theme = themes.find((t) => t.lines.length > 0 && t.lines.every((l) => lines.has(l))) ?? themes.find((t) => !!themeLine?.endsWith(": " + t.name)) ?? (pn && pn.values.length > 1 ? themes.find((t) => t.row === pn.values[0]) : void 0);
  const pool = theme ? poolOf(theme.pool, item.ilvl).filter((e) => e.weight > 0 && (e.def.generation === 1 || e.def.generation === 2)) : [];
  const inPool = (m) => pool.find((e) => e.def.id === m.id);
  const isStack = has35 && item.ilvl >= 84 && (size === "Large" && cr.large.stackerPassives.includes(passives) || size === "Medium" && cr.medium.stackerPassives.includes(passives) || size === "Small" && cr.small.stackerPassives.includes(passives));
  const isGoodPassives = size === "Large" && cr.large.notablePassives.includes(passives) || size === "Medium" && cr.medium.notablePassives.includes(passives) || size === "Small" && cr.small.notablePassives.includes(passives);
  const notable = (m) => m.id.startsWith("AfflictionNotable");
  const isMeta = (m) => !!catalogMods.get(m.id)?.families.some((f) => metaNotableFams.has(f));
  let wantedMods, factor = 1, what = "";
  let stackCost = 0;
  if (has35 && item.ilvl >= 84) {
    const pAlt = curPrice("alt", day) + 0.05;
    const pFossil = curPrice("res1", day) + priceOf(DB.fossils.Fundamental, day);
    stackCost = Math.min(220 * Math.pow(6.5, goodSmall) * pAlt, 18 * Math.pow(4.2, goodSmall) * pFossil) * (isStack ? 1 : CLUSTER.wrongPassives);
    wantedMods = [];
    what = `Cluster 35% Effect + ${goodSmall}x T1/T2 Small (Alt/Fossil)`;
  } else if (metaNot > 0) {
    wantedMods = mods.filter((m) => notable(m) && isMeta(m));
    factor = isGoodPassives ? 1 : CLUSTER.wrongPassives;
    what = `Cluster ${metaNot} Meta Notable${metaNot > 1 ? "s" : ""}${regNot ? ` (+${regNot} other)` : ""}`;
  } else {
    wantedMods = mods.filter((m) => notable(m));
    factor = CLUSTER.regularFactor * (isGoodPassives ? 1 : CLUSTER.wrongPassives);
    what = `Cluster ${regNot} Notable${regNot > 1 ? "s" : ""}`;
  }
  const wanted = wantedMods.map(inPool).filter((e) => !!e).sort((a, b) => a.weight - b.weight);
  let craftCost = stackCost;
  let bestPath = stackCost ? what : "Cluster Base Floor";
  if (wanted.length) {
    const steps = [curPrice("alt", day) + 0.05, curPrice("regal", day), curPrice("exalt", day)];
    const taken = /* @__PURE__ */ new Set();
    let cost = 0;
    wanted.forEach((e, k) => {
      const open = pool.filter((x) => !x.def.families.some((f) => taken.has(f)));
      const side = open.filter((x) => x.def.generation === e.def.generation).reduce((a, x) => a + x.weight, 0);
      const all = open.reduce((a, x) => a + x.weight, 0);
      const p = k === 0 ? CLUSTER.altSide * e.weight / Math.max(1, side) : e.weight / Math.max(1, all);
      cost = (cost + steps[Math.min(2, k)]) / Math.max(1e-6, p);
      e.def.families.forEach((f) => taken.add(f));
    });
    craftCost = Math.pow(cost, CLUSTER.searchW) * factor;
    bestPath = `${what} (Alt + Regal/Exalt)`;
  }
  const total = Math.max(valuation.minPriceChaos, Math.round(baseFloor + craftCost));
  return {
    fairChaos: total,
    rawCraftChaos: Math.round(craftCost),
    demandFactor: 1,
    bestPath,
    bestDetail: `${size} ${passives}p, base ${Math.round(baseFloor)}c + craft ${Math.round(craftCost)}c`,
    topPaths: [{ name: bestPath, costChaos: Math.round(craftCost), detail: `Base ${Math.round(baseFloor)}c` }],
    archetype: "Cluster Jewel",
    archetypePop: 1,
    targetMods: [],
    deadMods: [],
    baseFloorChaos: Math.round(baseFloor),
    implicitAddonChaos: 0,
    implicitMult: 1,
    divChaos
  };
}
var ARCHETYPES2 = rareMatrix.archetypes.list;
var ARCH_SLOTS = ARCHETYPES2.map((a) => new Set(a.slots));
var ARCH_WEP = ARCHETYPES2.map((a) => a.weaponCategories ? new Set(a.weaponCategories) : null);
var JEWEL_DEMAND = [
  [/increased maximum Life$/, 1],
  [/increased maximum Energy Shield$/, 0.9],
  [/Critical Strike Multiplier/, 1],
  [/Damage over Time Multiplier/, 1],
  [/^\+\d+ to maximum Life$/, 0.8],
  [/Avoid being (Shocked|Ignited|Frozen)|Avoid Elemental Ailments/, 0.55],
  [/increased (Attack|Cast) Speed$/, 0.6],
  [/Mana Reservation Efficiency/, 0.5],
  [/to maximum Energy Shield$/, 0.5],
  [/Damage (to Attacks )?with (Bow|Wand) Attacks|Damage to Attacks with Bows|Damage with (Bow|Wand) Attacks/, 0.45],
  [/to all Elemental Resistances$|to Chaos Resistance$/, 0.45],
  [/^Minions (deal \d+% increased Damage|have \d+% increased (Attack|Cast) Speed)/, 0.45],
  [/increased (Fire|Cold|Lightning|Chaos|Elemental|Spell|Physical|Projectile|Area) Damage$|increased Damage$/, 0.3]
];
var jewelDemand = (text) => JEWEL_DEMAND.find(([re]) => re.test(text))?.[1] ?? 0.12;
function estimateCostToRecreate(item, phase) {
  const day = phase.leagueDay;
  const divChaos = curPrice("divine", day);
  const mirrorChaos = curPrice("mirror", day);
  const baseFloor = craftingBaseValueChaos(item, phase, divChaos);
  if (item.rarity === "normal") {
    return {
      fairChaos: Math.max(valuation.minPriceChaos, Math.round(baseFloor)),
      rawCraftChaos: 0,
      demandFactor: 1,
      bestPath: "Normal Crafting Base",
      bestDetail: `poe.ninja / iLvl base floor (${Math.round(baseFloor)}c)`,
      topPaths: [],
      archetype: "Base",
      archetypePop: 1,
      targetMods: [],
      deadMods: [],
      baseFloorChaos: Math.round(baseFloor),
      implicitAddonChaos: 0,
      implicitMult: 1,
      divChaos
    };
  }
  if (item.category === "jewel.cluster") {
    return estimateClusterC2R(item, phase, day, divChaos);
  }
  if (item.category === "weapon.rod" || item.baseType === "Fishing Rod") {
    return {
      fairChaos: Math.max(valuation.minPriceChaos, Math.round(baseFloor)),
      rawCraftChaos: 0,
      demandFactor: 1,
      bestPath: "Fishing Rod Base",
      bestDetail: `Base floor (${Math.round(baseFloor)}c)`,
      topPaths: [],
      archetype: "Novelty",
      archetypePop: 0.1,
      targetMods: [],
      deadMods: [],
      baseFloorChaos: Math.round(baseFloor),
      implicitAddonChaos: 0,
      implicitMult: 1,
      divChaos
    };
  }
  const slot = item.slot;
  const slotCfg = rareMatrix.slots[slot];
  const base = baseByName.get(item.baseType);
  const rules = base ? affixRules(base.implicits) : { prefixes: 3, suffixes: 3, prefixEffect: 0, suffixEffect: 0 };
  const maxPre = item.rarity === "magic" ? 1 : item.category?.startsWith("jewel") ? Math.min(2, rules.prefixes) : rules.prefixes;
  const maxSuf = item.rarity === "magic" ? 1 : item.category?.startsWith("jewel") ? Math.min(2, rules.suffixes) : rules.suffixes;
  const isJewel = !!item.category?.startsWith("jewel");
  const pool = getCombinedPool(base, item.ilvl, item.influences);
  const rawMods = (item.mods ?? []).filter((m) => !m.veiled && (m.kind === "prefix" || m.kind === "suffix"));
  let bestArchIdx = -1;
  let bestArchScore = -1;
  for (let a = 0; a < ARCHETYPES2.length; a++) {
    if (!ARCH_SLOTS[a].has(slot)) continue;
    if (ARCH_WEP[a] && (!item.category || !ARCH_WEP[a].has(item.category))) continue;
    let score = 0;
    for (let i = 0; i < rawMods.length; i++) {
      const m = rawMods[i];
      const mp = getModProfile(m.id);
      if (!mp) continue;
      const u2 = mp.vec[a];
      if (u2 <= 0) continue;
      const def = catalogMods.get(m.id);
      const q = tierQuality(m.tier, m.tierCount ?? def?.tierCount);
      const chaseBoost = mp.primaryTier === "chase" ? 2.2 : 1;
      score += u2 * q * chaseBoost * (m.crafted ? 0.65 : 1);
    }
    score *= Math.pow(ARCHETYPES2[a].popularity, 0.2);
    if (score > bestArchScore) {
      bestArchScore = score;
      bestArchIdx = a;
    }
  }
  const archName = bestArchIdx >= 0 ? ARCHETYPES2[bestArchIdx].label : "Generic";
  const archPop = bestArchIdx >= 0 ? ARCHETYPES2[bestArchIdx].popularity : 0.5;
  let allowedJewelCondition = null;
  if (isJewel) {
    const condScores = /* @__PURE__ */ new Map();
    for (const m of rawMods) {
      const ck = jewelConditionKey(m.lines.map((l) => l.text).join(" "));
      if (!ck) continue;
      const mp = getModProfile(m.id);
      const u2 = bestArchIdx >= 0 ? mp?.vec[bestArchIdx] ?? 0 : mp?.maxUtility ?? 0;
      condScores.set(ck, (condScores.get(ck) ?? 0) + u2 + 0.1);
    }
    let bestC = -1;
    for (const [ck, sc] of condScores) {
      if (sc > bestC) {
        bestC = sc;
        allowedJewelCondition = ck;
      }
    }
  }
  const targetMods = [];
  const elevatedMods = [];
  const deadMods = [];
  let lowUsefulFillerScore = 0;
  let preCount = 0, sufCount = 0;
  let deadPre = 0, deadSuf = 0;
  let nonTargetPre = 0, nonTargetSuf = 0;
  let strongCount = 0, t12Count = 0, chaseCount = 0, t1Count = 0, sourceUtility = 0;
  const goodVecs = [], goodText = [];
  let readiness = 0;
  let sumRollPct = 0;
  let fracturedTarget = null;
  for (let i = 0; i < rawMods.length; i++) {
    const m = rawMods[i];
    const def = catalogMods.get(m.id);
    const mp = getModProfile(m.id);
    const isPre = m.kind === "prefix";
    if (isPre) preCount++;
    else sufCount++;
    if (sourceOfMod.has(m.id)) {
      const uSrc = bestArchIdx >= 0 ? mp?.vec[bestArchIdx] ?? 0 : mp?.maxUtility ?? 0;
      if (uSrc >= 0.45) {
        strongCount++;
        sourceUtility += uSrc;
      } else if (isPre) nonTargetPre++;
      else nonTargetSuf++;
      continue;
    }
    const modText = m.lines.map((l) => l.text).join(" ");
    const jewelCond = isJewel ? jewelConditionKey(modText) : null;
    const jewelConflict = isJewel && jewelCond !== null && jewelCond !== allowedJewelCondition;
    const uArch = bestArchIdx >= 0 ? mp?.vec[bestArchIdx] ?? 0 : mp?.maxUtility ?? 0;
    const u2 = jewelConflict ? 0 : Math.max(uArch, mp && mp.primaryTier === "chase" && mp.maxUtility >= 0.85 ? mp.maxUtility * 0.85 : 0);
    const tCount = m.tierCount ?? def?.tierCount ?? 6;
    const rPct = rollPctOf(m, def);
    if (!m.crafted && !jewelConflict && uArch >= 0.55) readiness += u2 * (1 - 0.85 * (tCount > 1 ? (m.tier - 1) / (tCount - 1) : 0));
    const maxCraftTier = tCount <= 2 ? 2 : 3;
    const isCraftWorthyTier = m.tier <= maxCraftTier || m.crafted;
    const isCraftTarget = !!def && !jewelConflict && (u2 >= 0.45 && isCraftWorthyTier || m.fractured && mp?.isFractureChase && m.tier <= 2 || item.rarity === "magic" && u2 >= 0.4 && m.tier <= 2);
    if (!m.crafted && !jewelConflict && mp && m.tier <= goodTierOf(tCount)) {
      const floor = mp.primaryTier === "chase" && mp.maxUtility >= 0.85 ? mp.maxUtility * 0.85 : 0;
      goodVecs.push(Array.from(mp.vec, (x) => Math.max(x, floor)));
      goodText.push(`T${m.tier} ${m.lines[0]?.text ?? m.id}`);
    }
    if (!isCraftTarget) {
      if (isPre) nonTargetPre++;
      else nonTargetSuf++;
      if (u2 >= 0.4 && !jewelConflict) {
        lowUsefulFillerScore += u2 * tierQuality(m.tier, tCount);
      } else {
        deadMods.push(`${m.lines[0]?.text ?? m.id} (T${m.tier})`);
        if (isPre) deadPre++;
        else deadSuf++;
      }
      continue;
    }
    const side = isPre ? pool.pre : pool.suf;
    const statIds = def.stats.map((s) => s.id);
    const bench = checkBenchable(m, def, slot);
    const isInfMod = pool.infModIds.has(m.id) || (def.tags ?? []).includes("influence_mod");
    const info = {
      id: m.id,
      name: m.name,
      kind: isPre ? "prefix" : "suffix",
      tier: m.tier,
      tierCount: tCount,
      utility: u2,
      rollPct: rPct,
      pSingle: 0,
      tags: def.tags ?? [],
      statIds,
      primaryValue: Math.abs(m.values[0] ?? 0),
      maxStatValue: entryMaxVal(def),
      families: def.families,
      benchable: bench.benchable,
      benchCost: bench.cost,
      crafted: !!m.crafted,
      fractured: !!m.fractured,
      isInfluence: isInfMod,
      primaryTier: mp?.primaryTier ?? "support",
      primaryClass: mp?.primaryClass ?? "unknown",
      text: m.lines[0]?.text ?? m.id,
      archUtility: uArch
    };
    const elevBase = (def.tags ?? []).includes("elevated") ? catalogMods.get(def.elevates?.[0] ?? "") : void 0;
    const probeInfo = elevBase ? { ...info, statIds: elevBase.stats.map((s) => s.id), maxStatValue: entryMaxVal(elevBase), tier: elevBase.tier } : info;
    const rSingle = sideHitProbability(side, [probeInfo], 1, [], false, false);
    info.pSingle = rSingle.prob > 0 ? rSingle.prob : 2e-3;
    if (elevBase) elevatedMods.push(info);
    targetMods.push(info);
    sumRollPct += rPct;
    if (m.fractured) fracturedTarget = info;
    if (!m.crafted) {
      strongCount++;
      if (m.tier <= 2) t12Count++;
      if (m.tier === 1) t1Count++;
      if (info.primaryTier === "chase" && u2 >= 0.65 && m.tier <= 2) chaseCount++;
    }
  }
  const avgRollPct = targetMods.length > 0 ? sumRollPct / targetMods.length : 0.5;
  const impRes = computeImplicitsAndEnchants(item, bestArchIdx, day, divChaos);
  const sixLinkAddon = item.sockets?.some((g) => g.length >= 6) ? Math.round(1450 * curPrice("fusing", day)) : 0;
  if (item.rarity === "magic") {
    const preT = targetMods.filter((t) => t.kind === "prefix");
    const sufT = targetMods.filter((t) => t.kind === "suffix");
    const pAltClick = curPrice("alt", day) + 0.45 * curPrice("aug", day) + 0.06;
    const rPre = sideHitProbability(pool.pre, preT, 1, [], false, isJewel);
    const rSuf = sideHitProbability(pool.suf, sufT, 1, [], false, isJewel);
    if (slot === "flask" && targetMods.length >= 1) {
      const pHit = (preT.length ? rPre.prob : 1) * (sufT.length ? rSuf.prob : 1);
      const tries = pHit > 0 ? 1 / (pHit * (targetMods.length === 1 ? 0.72 : 0.85)) : 0;
      const rawMagic = tries * pAltClick;
      const dFac = targetMods.length === 2 && t12Count === 2 ? 0.95 : targetMods.length === 2 ? 0.45 : 0.12;
      const val = Math.max(baseFloor, rawMagic * dFac * (0.88 + 0.24 * avgRollPct));
      return {
        fairChaos: Math.max(valuation.minPriceChaos, Math.round(val)),
        rawCraftChaos: Math.round(rawMagic),
        demandFactor: dFac,
        bestPath: `Alt+Aug Flask (~${Math.round(tries)} Alts)`,
        bestDetail: `p=${(pHit * 100).toFixed(2)}%, ~${Math.round(tries)} Alts`,
        topPaths: [{ name: "Alt+Aug Flask", costChaos: Math.round(rawMagic), detail: `~${Math.round(tries)} Alts` }],
        archetype: archName,
        archetypePop: archPop,
        targetMods,
        deadMods,
        baseFloorChaos: Math.round(baseFloor),
        implicitAddonChaos: 0,
        implicitMult: 1,
        divChaos
      };
    }
    if (slot === "jewel" && item.corrupted && targetMods.length === 2 && t12Count === 2) {
      const pHit = rPre.prob * rSuf.prob;
      const tries = pHit > 0 ? 1 / (pHit * 0.85) : 0;
      const rawAdorned = Math.max(150, tries * pAltClick * 3);
      const finalAdorned = Math.round(rawAdorned * impRes.mult * (0.9 + 0.2 * avgRollPct));
      return {
        fairChaos: Math.max(valuation.minPriceChaos, finalAdorned),
        rawCraftChaos: Math.round(rawAdorned),
        demandFactor: 1,
        bestPath: `Adorned Magic Jewel (Alt+Aug + Vaal EV)`,
        bestDetail: `~${Math.round(tries)} Alts \xD7 Vaal EV \xD7 imp(${impRes.mult.toFixed(2)}x)`,
        topPaths: [{ name: "Alt+Aug + Vaal EV", costChaos: Math.round(rawAdorned), detail: `~${Math.round(tries)} Alts` }],
        archetype: archName,
        archetypePop: archPop,
        targetMods,
        deadMods,
        baseFloorChaos: Math.round(baseFloor),
        implicitAddonChaos: 0,
        implicitMult: impRes.mult,
        divChaos
      };
    }
    const donor = targetMods.find((t) => t.tier === 1 && getModProfile(t.id)?.isDonorClass && t.pSingle <= 0.015);
    if (!item.corrupted && !item.mirrored && donor) {
      const tries = 1 / (donor.pSingle * 0.72);
      const cleanMult = rawMods.length === 1 ? 1.15 : deadMods.length === 0 ? 1.35 : 0.72;
      const rawMagic = tries * pAltClick * cleanMult;
      const capped = rawMagic > 15 * divChaos ? 15 * divChaos * (1 + Math.log(rawMagic / (15 * divChaos))) : rawMagic;
      const total = Math.max(baseFloor + capped * (0.92 + 0.16 * avgRollPct), baseFloor);
      return {
        fairChaos: Math.max(valuation.minPriceChaos, Math.round(total)),
        rawCraftChaos: Math.round(rawMagic),
        demandFactor: cleanMult,
        bestPath: `Alt-Spam Donor (~${Math.round(tries)} Alts)`,
        bestDetail: `1-in-${Math.round(1 / donor.pSingle)} (${donor.text})`,
        topPaths: [{ name: "Alt-Spam Donor", costChaos: Math.round(rawMagic), detail: `~${Math.round(tries)} Alts` }],
        archetype: archName,
        archetypePop: archPop,
        targetMods,
        deadMods,
        baseFloorChaos: Math.round(baseFloor),
        implicitAddonChaos: 0,
        implicitMult: 1,
        divChaos
      };
    }
    if (!item.corrupted && !item.mirrored && targetMods.length >= 1) {
      let mS = 0, mWS = 0, pHit = 1, tries = 0;
      const ws = [];
      for (const t of targetMods) {
        const w = isJewel ? jewelDemand(t.text) : Math.min(1, Math.max(0, ((t.primaryTier === "chase" ? t.utility : t.archUtility ?? t.utility) - 0.4) / 0.35));
        const sI = -Math.log(Math.min(0.5, Math.max(1e-6, t.pSingle)));
        mS += sI;
        mWS += w * sI;
        pHit *= t.pSingle;
        ws.push(+w.toFixed(2));
        tries += 1 / (Math.max(1e-6, t.pSingle) * 0.72);
      }
      const W = mS ? mWS / mS : 0;
      const exact = tries * pAltClick;
      const val = exact > 1 ? Math.exp(Math.log(exact) * W) * (0.88 + 0.24 * avgRollPct) : 0;
      if (val > baseFloor + 1) {
        const fmt2 = (x) => x >= divChaos ? `${(x / divChaos).toFixed(2)}d` : `${Math.round(x)}c`;
        return {
          fairChaos: Math.max(valuation.minPriceChaos, Math.round(val)),
          rawCraftChaos: Math.round(exact),
          demandFactor: +W.toFixed(3),
          bestPath: `Alt+Aug target (~${Math.round(tries)} Alts)`,
          bestDetail: `${targetMods.length} target mod(s), ${pAltClick.toFixed(2)}c/click`,
          topPaths: [{ name: "Alt+Aug target", costChaos: Math.round(exact), detail: `~${Math.round(tries)} Alts` }],
          archetype: archName,
          archetypePop: archPop,
          targetMods,
          deadMods,
          baseFloorChaos: Math.round(baseFloor),
          implicitAddonChaos: 0,
          implicitMult: 1,
          divChaos,
          formula: [
            `exact alt cost = sum of 1 / (p_i * 0.72) = ${Math.round(tries)} tries * ${pAltClick.toFixed(2)}c = ${fmt2(exact)}`,
            `demand share W = ${W.toFixed(3)} (weights ${ws.join(", ")}) -> exact^W = ${fmt2(Math.exp(Math.log(exact) * W))}`,
            `* rolls ${(0.88 + 0.24 * avgRollPct).toFixed(3)} = ${fmt2(val)} (base floor ${fmt2(baseFloor)})`
          ]
        };
      }
    }
    return {
      fairChaos: Math.max(valuation.minPriceChaos, Math.round(baseFloor)),
      rawCraftChaos: 0,
      demandFactor: 0.1,
      bestPath: "Magic Base Floor",
      bestDetail: `Base ${Math.round(baseFloor)}c`,
      topPaths: [],
      archetype: archName,
      archetypePop: archPop,
      targetMods,
      deadMods,
      baseFloorChaos: Math.round(baseFloor),
      implicitAddonChaos: 0,
      implicitMult: 1,
      divChaos
    };
  }
  const essSlot = weaponEssenceSlot(item.category, slot);
  const infCount = item.influences ? Object.keys(item.influences).length : 0;
  const isEldritchEligible = !item.influences && !item.synthesised && ["body", "helmet", "gloves", "boots"].includes(slot);
  const avgPreSlots = isJewel ? 1.7 : Math.min(maxPre, 2.35);
  const avgSufSlots = isJewel ? 1.7 : Math.min(maxSuf, 2.35);
  const naturalTargets = targetMods.filter((t) => !t.crafted);
  const craftedBenchFee = targetMods.filter((t) => t.crafted).reduce((s, t) => s + t.benchCost, 0);
  const decompositions = [
    { targets: naturalTargets, benchFee: craftedBenchFee, benchNote: craftedBenchFee ? " + Bench" : "" }
  ];
  if (craftedBenchFee === 0 && naturalTargets.length >= 2) {
    const benchCands = naturalTargets.filter((t) => t.benchable && !t.fractured).sort((a, b) => a.pSingle - b.pSingle);
    if (benchCands.length > 0) {
      const sub = benchCands[0];
      decompositions.push({
        targets: naturalTargets.filter((t) => t !== sub),
        benchFee: sub.benchCost,
        benchNote: ` + Bench(${sub.primaryClass})`
      });
    }
  }
  const allQuotes = [];
  const elevationAddon = elevatedMods.reduce((a, t) => a + 2 * (curPrice("dominance", day) + curPrice("exalt", day) / Math.max(0.02, t.pSingle)), 0);
  const veiledCount = (item.mods ?? []).filter((m) => m.veiled).length;
  const veiledAddon = veiledCount * curPrice("veiledExalt", day) * LXF.veiledChaos;
  const doubleInfAddon = (infCount >= 2 ? curPrice("awakener", day) + 60 : 0) + elevationAddon + veiledAddon;
  for (const dec of decompositions) {
    const tAll = dec.targets;
    const tPre = tAll.filter((t) => t.kind === "prefix");
    const tSuf = tAll.filter((t) => t.kind === "suffix");
    if (tAll.length === 0) {
      allQuotes.push({ name: "Ground Drop / Bench Only", costChaos: dec.benchFee, detail: "No craft targets" });
      continue;
    }
    if (!fracturedTarget) {
      const direct = solveDirectSpam(pool, tPre, tSuf, essSlot, day, avgPreSlots, avgSufSlots, dec.benchFee, isJewel);
      for (const q of direct) {
        allQuotes.push({
          name: q.name + (dec.benchNote && !q.name.includes("Bench") ? dec.benchNote : ""),
          costChaos: q.costChaos + doubleInfAddon,
          detail: q.detail
        });
      }
    }
    if (!fracturedTarget && !isJewel) {
      const p2 = solvePlus2GemCraft(pool, tPre, tSuf, day, divChaos, dec.benchFee);
      if (p2) allQuotes.push(p2);
    }
    if (!isJewel && tPre.length >= 1 && tSuf.length >= 1 && !fracturedTarget) {
      const preQ = solveDirectSpam(pool, tPre, [], essSlot, day, avgPreSlots, avgSufSlots, 0, false).sort((a, b) => a.costChaos - b.costChaos)[0];
      if (preQ) {
        const sufFin = solveMetamodFinishSide(pool.suf, tSuf, day, divChaos, dec.benchFee);
        if (sufFin) {
          allQuotes.push({
            name: `Split [P->S]: ${preQ.name} -> ${sufFin.name}`,
            costChaos: preQ.costChaos + sufFin.costChaos + doubleInfAddon,
            detail: `P(${Math.round(preQ.costChaos)}c) + S(${Math.round(sufFin.costChaos)}c)`
          });
        }
      }
      const sufQ = solveDirectSpam(pool, [], tSuf, essSlot, day, avgPreSlots, avgSufSlots, 0, false).sort((a, b) => a.costChaos - b.costChaos)[0];
      if (sufQ) {
        const preFin = solveMetamodFinishSide(pool.pre, tPre, day, divChaos, dec.benchFee);
        if (preFin) {
          allQuotes.push({
            name: `Split [S->P]: ${sufQ.name} -> ${preFin.name}`,
            costChaos: sufQ.costChaos + preFin.costChaos + doubleInfAddon,
            detail: `S(${Math.round(sufQ.costChaos)}c) + P(${Math.round(preFin.costChaos)}c)`
          });
        }
      }
    }
    if (isEldritchEligible && tPre.length >= 1 && tSuf.length >= 1 && !fracturedTarget) {
      const preQ = solveDirectSpam(pool, tPre, [], essSlot, day, avgPreSlots, avgSufSlots, 0, false).sort((a, b) => a.costChaos - b.costChaos)[0];
      if (preQ) {
        const elSuf = solveEldritchFinishSide(pool.suf, tSuf, day, dec.benchFee);
        if (elSuf) {
          allQuotes.push({
            name: `Eldritch [P->S]: ${preQ.name} -> ${elSuf.name}`,
            costChaos: preQ.costChaos + elSuf.costChaos,
            detail: `P(${Math.round(preQ.costChaos)}c) + Eldritch S(${Math.round(elSuf.costChaos)}c)`
          });
        }
      }
      const sufQ = solveDirectSpam(pool, [], tSuf, essSlot, day, avgPreSlots, avgSufSlots, 0, false).sort((a, b) => a.costChaos - b.costChaos)[0];
      if (sufQ) {
        const elPre = solveEldritchFinishSide(pool.pre, tPre, day, dec.benchFee);
        if (elPre) {
          allQuotes.push({
            name: `Eldritch [S->P]: ${sufQ.name} -> ${elPre.name}`,
            costChaos: sufQ.costChaos + elPre.costChaos,
            detail: `S(${Math.round(sufQ.costChaos)}c) + Eldritch P(${Math.round(elPre.costChaos)}c)`
          });
        }
      }
    }
    const fracCandidates = fracturedTarget ? [fracturedTarget] : !item.influences && !item.synthesised && !isJewel && tAll.length >= 3 ? [[...tAll].sort((a, b) => a.pSingle - b.pSingle)[0]] : [];
    for (const fm of fracCandidates) {
      const fBaseCost = fracturedBaseCostChaos(fm, baseFloor, item, day, divChaos);
      const remPre = fm.kind === "prefix" ? tPre.filter((x) => x !== fm) : tPre;
      const remSuf = fm.kind === "suffix" ? tSuf.filter((x) => x !== fm) : tSuf;
      const kPre = fm.kind === "prefix" ? Math.max(0.8, avgPreSlots - 0.9) : avgPreSlots;
      const kSuf = fm.kind === "suffix" ? Math.max(0.8, avgSufSlots - 0.9) : avgSufSlots;
      let bestFinish = null;
      const remDirect = solveDirectSpam(pool, remPre, remSuf, essSlot, day, kPre, kSuf, dec.benchFee, isJewel);
      if (remDirect.length) bestFinish = remDirect.sort((a, b) => a.costChaos - b.costChaos)[0];
      if (!isJewel && remPre.length >= 1 && remSuf.length >= 1) {
        const fracIsPre = fm.kind === "prefix";
        const side1Q = fracIsPre ? solveDirectSpam(pool, remPre, [], essSlot, day, kPre, kSuf, 0, false).sort((a, b) => a.costChaos - b.costChaos)[0] : solveDirectSpam(pool, [], remSuf, essSlot, day, kPre, kSuf, 0, false).sort((a, b) => a.costChaos - b.costChaos)[0];
        if (side1Q) {
          const s2Side = fracIsPre ? pool.suf : pool.pre;
          const s2Rem = fracIsPre ? remSuf : remPre;
          const s2Meta = solveMetamodFinishSide(s2Side, s2Rem, day, divChaos, dec.benchFee);
          const s2Eld = isEldritchEligible ? solveEldritchFinishSide(s2Side, s2Rem, day, dec.benchFee) : null;
          const s2Best = [s2Meta, s2Eld].filter((x) => !!x).sort((a, b) => a.costChaos - b.costChaos)[0];
          if (s2Best && (!bestFinish || side1Q.costChaos + s2Best.costChaos < bestFinish.costChaos)) {
            bestFinish = {
              name: `${side1Q.name} -> ${s2Best.name}`,
              costChaos: side1Q.costChaos + s2Best.costChaos,
              detail: `Side1(${Math.round(side1Q.costChaos)}c) + Side2(${Math.round(s2Best.costChaos)}c)`
            };
          }
        }
      }
      if (bestFinish) {
        const equivMult = fracturedTarget ? 1 : 1.05;
        allQuotes.push({
          name: `Fractured (${fm.primaryClass} T${fm.tier}) + ${bestFinish.name}`,
          costChaos: (fBaseCost + bestFinish.costChaos) * equivMult,
          detail: `FracBase(${Math.round(fBaseCost)}c) + Finish(${Math.round(bestFinish.costChaos)}c)`
        });
      }
    }
    if (infCount >= 2 && tAll.filter((t) => t.isInfluence).length >= 2) {
      const infMods = tAll.filter((t) => t.isInfluence).slice(0, 2);
      const pAwak = curPrice("awakener", day) * LXF.awakenerOrb;
      const pAltClick = curPrice("alt", day) + 0.45 * curPrice("aug", day) + 0.06;
      const donor1Cost = Math.min(4 * divChaos, 1 / Math.max(1e-4, infMods[0].pSingle * 0.72) * pAltClick) + 30;
      const donor2Cost = Math.min(4 * divChaos, 1 / Math.max(1e-4, infMods[1].pSingle * 0.72) * pAltClick) + baseFloor;
      const awakBaseCost = pAwak + donor1Cost + donor2Cost;
      const remAll = tAll.filter((t) => !infMods.includes(t));
      const remPre = remAll.filter((t) => t.kind === "prefix");
      const remSuf = remAll.filter((t) => t.kind === "suffix");
      if (remAll.length === 0) {
        allQuotes.push({
          name: "Awakener's Orb (2 Inf Mods)",
          costChaos: awakBaseCost + dec.benchFee,
          detail: `Awak(${Math.round(pAwak)}c) + Donors(${Math.round(donor1Cost + donor2Cost)}c)`
        });
      } else if (remPre.length === 0 || remSuf.length === 0) {
        const remSide = remPre.length > 0 ? pool.pre : pool.suf;
        const remList = remPre.length > 0 ? remPre : remSuf;
        const fin = solveMetamodFinishSide(remSide, remList, day, divChaos, dec.benchFee);
        const bootsVeilLife = slot === "boots" && remPre.length === 2 && remPre.some((m) => m.primaryClass === "boots_ms") && remPre.some((m) => m.primaryClass === "life_flat") ? 3.2 * (2 * divChaos + curPrice("veiledChaos", day)) * LXF.veiledChaos + 4 : Infinity;
        const finCost = Math.min(fin?.costChaos ?? Infinity, bootsVeilLife);
        if (Number.isFinite(finCost)) {
          allQuotes.push({
            name: bootsVeilLife < (fin?.costChaos ?? Infinity) ? "Awakener's Orb -> Lock 2d + Veiled MS + Bench Life" : `Awakener's Orb -> ${fin.name}`,
            costChaos: awakBaseCost + finCost,
            detail: `Awak(${Math.round(awakBaseCost)}c) + Finish(${Math.round(finCost)}c)`
          });
        }
      } else {
        const finPre = solveMetamodFinishSide(pool.pre, remPre, day, divChaos, 0);
        const finSuf = solveMetamodFinishSide(pool.suf, remSuf, day, divChaos, dec.benchFee);
        const pBoth = sideHitProbability(pool.pre, remPre, 1.5).prob * sideHitProbability(pool.suf, remSuf, 1.5).prob;
        const finCost = Math.min(
          pBoth > 0 ? awakBaseCost / pBoth : Infinity,
          finPre && finSuf ? awakBaseCost + (finPre.costChaos + finSuf.costChaos) * 4 : Infinity
        );
        if (Number.isFinite(finCost)) {
          allQuotes.push({
            name: "Awakener's Orb + Endgame Metamod/Lock Finish",
            costChaos: finCost,
            detail: `Awak(${Math.round(awakBaseCost)}c) + 2-side T1 finish`
          });
        }
      }
    }
    if (infCount <= 1 && !item.synthesised && !fracturedTarget && !isJewel && tAll.length >= 4) {
      const rec = solveKingsmarchRecombinator(pool, tPre, tSuf, essSlot, day, baseFloor, divChaos, isEldritchEligible, false);
      if (rec) allQuotes.push(rec);
    }
  }
  allQuotes.sort((a, b) => a.costChaos - b.costChaos);
  const bestQuote = allQuotes[0] ?? { name: "Ground Drop / Junk", costChaos: 0, detail: "No craft-worthy mods" };
  const exactCraftChaos = Number.isFinite(bestQuote.costChaos) ? bestQuote.costChaos : 0;
  const DEM = { tier: [1, 1, 1, 1], coreTier: [1, 1, 0.8, 0.65, 0.5], interchangeable: 0.85, support: 0.5, fitLo: 0.4, fitSpan: 0.35, jewelSearch: 3, jewelTail: 0.5, gearSearch: 5, gearTail: 0.5 };
  let sumS = 0, sumWS = 0;
  let jewelCritSum = 0, jewelDotSum = 0, jewelHasLife = false;
  if (isJewel) for (const t of targetMods) {
    if (/Critical Strike Multiplier/.test(t.text)) jewelCritSum += t.utility;
    if (/Damage over Time Multiplier/.test(t.text)) jewelDotSum += t.utility;
    if (/increased maximum (Life|Energy Shield)$/.test(t.text)) jewelHasLife = true;
  }
  const jewelMinor = jewelCritSum && jewelDotSum ? jewelCritSum >= jewelDotSum ? /Damage over Time Multiplier/ : /Critical Strike Multiplier/ : null;
  const jewelLifeMult = isJewel && item.category !== "jewel.abyss" && !jewelHasLife ? 0.8 : 1;
  for (const t of targetMods) {
    const sI = -Math.log(Math.min(0.5, Math.max(1e-6, t.pSingle)));
    let w = 1;
    if (isJewel && !t.crafted && !t.fractured) {
      w = jewelDemand(t.text) * jewelLifeMult * (jewelMinor && jewelMinor.test(t.text) ? 0.3 : 1);
    } else if (!t.crafted && !t.fractured) {
      const uFit = t.primaryTier === "chase" ? t.utility : t.archUtility ?? t.utility;
      const fit = Math.min(1, Math.max(0, (uFit - DEM.fitLo) / DEM.fitSpan));
      const pt = t.primaryTier === "support" ? DEM.support : t.primaryTier === "junk" ? 0 : 1;
      const tq = t.primaryTier === "chase" ? 1 : DEM.coreTier[Math.min(4, Math.max(1, t.tier))] ?? 0.25;
      const swap = t.primaryTier !== "chase" && /to (Fire|Cold|Lightning) Resistance$|^\+\d+ to (Strength|Dexterity|Intelligence)$/.test(t.text) ? DEM.interchangeable : 1;
      w = Math.min(1, fit * pt * tq * swap);
    }
    ;
    t.demandWeight = w;
    t.__s = sI;
  }
  const ranked = [...targetMods].sort((a, b) => b.demandWeight * b.utility - a.demandWeight * a.utility || b.__s - a.__s);
  let sumWSFull = 0;
  ranked.forEach((t, rank) => {
    const tt = t;
    if (isJewel && rank >= DEM.jewelSearch && !tt.crafted && !tt.fractured) tt.demandWeight *= Math.pow(DEM.jewelTail, rank - DEM.jewelSearch + 1);
    sumWSFull += tt.demandWeight * tt.__s;
    if (!isJewel && chaseCount <= 1 && rank >= DEM.gearSearch && !tt.crafted && !tt.fractured && tt.primaryTier !== "chase") tt.demandWeight *= Math.pow(DEM.gearTail, rank - DEM.gearSearch + 1);
    tt.demandWeight = +tt.demandWeight.toFixed(2);
    sumS += tt.__s;
    sumWS += tt.demandWeight * tt.__s;
  });
  const searchShare = sumS > 0 ? sumWS / sumS : 1;
  const searchShareFull = sumS > 0 ? sumWSFull / sumS : 1;
  let rawCraftChaos = exactCraftChaos > 1 ? Math.exp(Math.log(exactCraftChaos) * searchShare) : exactCraftChaos;
  const sumUtility = targetMods.reduce((s, t) => s + t.utility * tierQuality(t.tier, t.tierCount) * (t.crafted ? 0.65 : 1), 0) + 0.15 * lowUsefulFillerScore + sourceUtility;
  let demandFactor = 0;
  if (targetMods.length === 0) {
    demandFactor = 0;
  } else if (strongCount === 0 && !fracturedTarget) {
    demandFactor = Math.min(0.06, 0.02 * sumUtility);
  } else if (strongCount === 1 && !fracturedTarget) {
    demandFactor = chaseCount >= 1 ? 0.35 + 0.12 * sumUtility : 0.08 + 0.08 * Math.min(1.5, sumUtility);
  } else if (strongCount === 2 && !fracturedTarget) {
    demandFactor = 0.22 + 0.18 * Math.min(2, sumUtility);
  } else if (strongCount === 3) {
    demandFactor = 0.45 + 0.14 * Math.min(3, sumUtility);
  } else if (strongCount === 4) {
    demandFactor = 0.68 + 0.09 * Math.min(4, sumUtility);
  } else {
    demandFactor = 0.85 + 0.06 * Math.min(5, sumUtility);
  }
  demandFactor *= 0.72 + 0.36 * Math.pow(Math.min(1, archPop), 0.35);
  let build;
  if (BUILD.enabled && targetMods.length) {
    const ids = targetMods.map((t) => t.id);
    for (const key of buildKeysOf(item)) {
      const ref = buildDemand.slots[key]?.ref;
      if (!ref) continue;
      const score = buildScore(key, ids);
      const mult = Math.min(BUILD.max, Math.max(BUILD.min, Math.pow(score / ref, BUILD.exp)));
      if (!build || mult > build.mult) build = { key, score: +score.toFixed(3), ref, mult: +mult.toFixed(3) };
    }
    if (build) {
      for (const t of targetMods) t.buildShare = buildShareOf(build.key, t.id) ?? 0;
      demandFactor *= build.mult;
    }
  }
  const slotBuyers = targetMods.length ? slotBuyersOf(item.slot) : null;
  if (slotBuyers) demandFactor *= slotBuyers.mult;
  const sideBrick = (full, nonTarget) => full && nonTarget >= 1 ? isEldritchEligible ? nonTarget >= 2 ? 0.52 : 0.72 : nonTarget >= 2 ? 0.42 : 0.62 : 1;
  const brickPre = sideBrick(preCount >= maxPre, nonTargetPre) * Math.pow(0.95, deadPre);
  const brickSuf = sideBrick(sufCount >= maxSuf, nonTargetSuf) * Math.pow(0.95, deadSuf);
  const tgtPreN = targetMods.filter((t) => t.kind === "prefix").length, tgtSufN = targetMods.filter((t) => t.kind === "suffix").length;
  const halfSide = isJewel || item.corrupted || item.mirrored ? null : tgtPreN >= 2 && tgtSufN === 0 && nonTargetSuf >= 1 ? "prefix" : tgtSufN >= 2 && tgtPreN === 0 && nonTargetPre >= 1 ? "suffix" : null;
  const brickOther = halfSide === "prefix" ? brickSuf : halfSide === "suffix" ? brickPre : 1;
  const brickFactor = halfSide ? brickPre * brickSuf / brickOther : brickPre * brickSuf;
  const isTopBase = TOP_BASES.has(item.baseType) || (base ? base.dropLevel >= 73 : false);
  const baseDesirability = isTopBase ? 1.12 : base && base.dropLevel < 55 && !isJewel && slot !== "ring" && slot !== "amulet" && slot !== "belt" ? 0.55 : 0.9;
  const ilvlBonus = item.ilvl >= 86 ? 1.08 : item.ilvl >= 84 ? 1.04 : item.ilvl >= 82 ? 1.01 : 1;
  const rollFactor2 = 0.86 + 0.28 * avgRollPct;
  const isTrueMirrorCandidate = strongCount >= maxPre + maxSuf && t1Count >= maxPre + maxSuf - 1 && chaseCount >= 2 && searchShareFull >= 0.95 && deadMods.length === 0 && !isEldritchEligible && !isJewel && (slot === "weapon" || infCount >= 1 || !!item.synthesised);
  if (isTrueMirrorCandidate && exactCraftChaos > 1) rawCraftChaos = Math.exp(Math.log(exactCraftChaos) * searchShareFull);
  let netCraftChaos = rawCraftChaos;
  if (!isTrueMirrorCandidate) {
    const knee = isJewel ? 1.5 * divChaos : 5 * divChaos;
    const exp = isJewel ? 0.42 : 0.6;
    if (netCraftChaos > knee) {
      netCraftChaos = knee * Math.pow(netCraftChaos / knee, exp);
    }
  }
  let craftMarketChaos = netCraftChaos * demandFactor * brickFactor * baseDesirability * ilvlBonus * rollFactor2;
  const steps = {
    exact: Math.round(exactCraftChaos),
    search: Math.round(rawCraftChaos),
    damped: Math.round(netCraftChaos),
    searchShare: +searchShare.toFixed(3),
    demand: +demandFactor.toFixed(3),
    brick: +brickFactor.toFixed(3),
    base: baseDesirability,
    ilvl: ilvlBonus,
    rolls: +rollFactor2.toFixed(3),
    market: Math.round(craftMarketChaos)
  };
  let payoffFloor = 0;
  if (!isJewel && strongCount >= 3 && searchShare >= PAYOFF.minSearchShare && brickFactor >= 0.95 && rawCraftChaos > 0) {
    const knee = PAYOFF.kneeDiv * divChaos;
    const soft = rawCraftChaos > knee ? knee * Math.pow(rawCraftChaos / knee, PAYOFF.exp) : rawCraftChaos;
    const premium = PAYOFF.premium[Math.min(2, strongCount - 3)];
    const [f0, f1] = PAYOFF.fadeDiv.map((d) => d * divChaos);
    const fade = rawCraftChaos <= f0 ? 0 : rawCraftChaos >= f1 ? 1 : Math.log(rawCraftChaos / f0) / Math.log(f1 / f0);
    payoffFloor = Math.min(premium * soft * rollFactor2, (PAYOFF.maxLift - (PAYOFF.maxLift - 1) * fade) * craftMarketChaos);
  }
  const __f = [];
  const __c = (x) => x >= divChaos ? `${(x / divChaos).toFixed(2)}d` : `${Math.round(x)}c`;
  if (veiledCount) __f.push(`unrevealed veiled ${veiledCount}: Veiled Exalted Orb, + ${__c(veiledAddon)} on every path`);
  if (elevatedMods.length) __f.push(`elevated ${elevatedMods.length}: Orb of Dominance 50/50, + ${__c(elevationAddon)} on every path`);
  __f.push(`exact craft = ${__c(exactCraftChaos)} (cheapest of ${allQuotes.length} paths: ${bestQuote.name})`);
  const __lx = offLocalExileSteps(bestQuote.name);
  if (__lx.length) __f.push(`not craftable in LocalExile yet: ${__lx.join(", ")} (priced x${LX_SURCHARGE})`);
  __f.push(`buyer search share W = ${searchShare.toFixed(3)} (mod weights ${targetMods.map((t) => t.demandWeight).join(", ")}) -> search cost = exact^W = ${__c(rawCraftChaos)}`);
  if (netCraftChaos !== rawCraftChaos) __f.push(`byproduct damping: knee ${__c(isJewel ? 1.5 * divChaos : 5 * divChaos)} * (raw/knee)^${isJewel ? 0.42 : 0.6} = ${__c(netCraftChaos)}`);
  else if (isTrueMirrorCandidate) __f.push("mirror candidate: no byproduct damping");
  __f.push(`demand = ${demandFactor.toFixed(3)} (strong ${strongCount}, chase ${chaseCount}, sumUtility ${sumUtility.toFixed(2)}, archetype "${archName}" pop ${archPop.toFixed(2)})`);
  if (build) __f.push(`build demand (best of ${buildKeysOf(item).length} tables: ${build.key}): top-3 share ${build.score} / ref ${build.ref} -> ^${BUILD.exp} in [${BUILD.min}, ${BUILD.max}] = x${build.mult} (in demand above)`);
  if (slotBuyers && slotBuyers.mult < 1) __f.push(`slot buyers: ${(100 * slotBuyers.share).toFixed(0)}% of builds wear a rare ${item.slot} / ref ${100 * SLOT_BUYERS.refShare}% -> ^${SLOT_BUYERS.exp} = x${slotBuyers.mult.toFixed(3)} (in demand above)`);
  __f.push(`market = ${__c(netCraftChaos)} * demand ${demandFactor.toFixed(3)} * brick ${brickFactor.toFixed(3)} * base ${baseDesirability.toFixed(2)} * ilvl ${ilvlBonus.toFixed(2)} * rolls ${rollFactor2.toFixed(3)} = ${__c(craftMarketChaos)}`);
  if (payoffFloor > craftMarketChaos) {
    __f.push(`craft payoff: min(${PAYOFF.premium[Math.min(2, strongCount - 3)]} * soft(search ${__c(rawCraftChaos)}, knee ${PAYOFF.kneeDiv}d ^${PAYOFF.exp}) * rolls, lift up to ${PAYOFF.maxLift} fading ${PAYOFF.fadeDiv.join("-")}d * market) = ${__c(payoffFloor)}`);
    craftMarketChaos = payoffFloor;
  }
  if (halfSide) {
    const otherFull = halfSide === "prefix" ? sufCount >= maxSuf : preCount >= maxPre;
    const cleanUp = 2.1 * divChaos * (otherFull && isEldritchEligible ? LXF.eldritchSides : 1);
    const clean = Math.max(0, craftMarketChaos - cleanUp);
    const halfValue = otherFull && !isEldritchEligible ? 0.5 * clean : clean;
    const brickValue = craftMarketChaos * brickOther;
    const v = Math.max(halfValue, brickValue);
    __f.push(`craft half (${halfSide}es): clean ${__c(craftMarketChaos)} - clean-up ${__c(cleanUp)}${otherFull && !isEldritchEligible ? " x 0.5 (both sides full)" : ""} = ${__c(halfValue)}, brick ${brickOther.toFixed(3)} = ${__c(brickValue)} -> ${__c(v)}`);
    craftMarketChaos = v;
  }
  if (!isJewel && slot !== "flask" && readiness > 0) {
    const readyFloor = Math.min(60, 1.7 * Math.pow(readiness, 2.31));
    if (readyFloor > craftMarketChaos) {
      craftMarketChaos = readyFloor;
      __f.push(`ready-to-wear floor: 1.7 * readiness ${readiness.toFixed(2)}^2.31 (max 60c) = ${__c(readyFloor)}`);
    }
  }
  let ceiling;
  const ceilingExempt = isJewel || slot === "flask" || slot === "trinket" || !!halfSide || isTrueMirrorCandidate || sourceUtility > 0 || veiledCount > 0 || elevatedMods.length > 0 || fracturedTarget !== null && fracturedTarget.tier <= 2 && !!getModProfile(fracturedTarget.id)?.isFractureChase || impRes.hasChaseImplicit && !item.corrupted || targetMods.some((t) => t.isInfluence && t.primaryTier === "chase");
  let goodCount = 0, goodArch = -1;
  for (let a = 0; a < (goodVecs[0]?.length ?? 0); a++) {
    const k = goodVecs.filter((v) => v[a] >= CEIL.goodUtility).length;
    if (k > goodCount) {
      goodCount = k;
      goodArch = a;
    }
  }
  const goodList = goodArch < 0 ? "" : goodText.filter((_, i) => goodVecs[i][goodArch] >= CEIL.goodUtility).join(", ");
  if (CEIL.enabled && !ceilingExempt && goodCount < CEIL.ceilingDiv.length) {
    const cap = CEIL.ceilingDiv[goodCount] * divChaos;
    ceiling = { good: goodCount, capChaos: Math.round(cap), applied: craftMarketChaos > cap };
    if (ceiling.applied) {
      __f.push(`tier ceiling: ${goodCount} good mod${goodCount === 1 ? "" : "s"}${goodArch >= 0 ? ` for ${ARCHETYPES2[goodArch].label} (${goodList})` : ""} -> at most ${CEIL.ceilingDiv[goodCount]}d = ${__c(cap)} (was ${__c(craftMarketChaos)})`);
      craftMarketChaos = cap;
    }
  }
  let fracFloor = 0;
  if (fracturedTarget && !item.corrupted && !item.mirrored && fracturedTarget.tier <= 2 && getModProfile(fracturedTarget.id)?.isFractureChase) {
    fracFloor = fracturedBaseCostChaos(fracturedTarget, baseFloor, item, day, divChaos) * 0.9;
  }
  const hasRealSpecialMod = !!fracturedTarget || impRes.hasChaseImplicit && !item.corrupted || targetMods.some((t) => t.isInfluence && t.primaryTier === "chase");
  let lockedWithoutReq = false;
  if (slotCfg?.requiredStatClasses?.length && !hasRealSpecialMod) {
    const hasReq = targetMods.some((t) => slotCfg.requiredStatClasses.some((rc) => getModProfile(t.id)?.classes.includes(rc)));
    if (!hasReq) {
      craftMarketChaos = Math.min(craftMarketChaos, slotCfg.missingRequiredCapChaos ?? 6);
      lockedWithoutReq = !!item.corrupted;
      __f.push(`missing required stat (${slotCfg.requiredStatClasses.join("/")}): capped at ${__c(craftMarketChaos)}`);
    }
  }
  const cappedImpAddon = item.eldritch ? Math.min(impRes.addonChaos, Math.max(15, (craftMarketChaos + baseFloor) * (impRes.hasChaseImplicit ? 1.65 : 0.75))) : impRes.addonChaos;
  let totalChaos = (craftMarketChaos + sixLinkAddon) * impRes.mult + cappedImpAddon;
  const softCap = isTrueMirrorCandidate ? 1.3 * mirrorChaos : isJewel ? 45 * divChaos : 0.85 * mirrorChaos;
  if (sixLinkAddon || impRes.mult !== 1 || cappedImpAddon) __f.push(`(market ${__c(craftMarketChaos)} + 6L ${__c(sixLinkAddon)}) * implicit ${impRes.mult.toFixed(2)} + implicit addon ${__c(cappedImpAddon)} = ${__c(totalChaos)}`);
  if (totalChaos > softCap) {
    totalChaos = softCap;
    __f.push(`soft cap ${isTrueMirrorCandidate ? "1.30 Mirror" : isJewel ? "45 Div (jewel)" : "0.85 Mirror"} = ${__c(softCap)}`);
  }
  let impFloor = impRes.floorChaos;
  if (lockedWithoutReq) {
    const cap = slotCfg?.missingRequiredCapChaos ?? 6;
    if (totalChaos > cap || impFloor > 0) __f.push(`corrupted without required stat: total capped at ${__c(cap)}, no implicit floor`);
    totalChaos = Math.min(totalChaos, cap);
    impFloor = 0;
  }
  const finalChaos = Math.max(valuation.minPriceChaos, Math.round(Math.max(totalChaos, baseFloor, fracFloor, impFloor)));
  __f.push(`final = max(${__c(totalChaos)}, base floor ${__c(baseFloor)}, fracture floor ${__c(fracFloor)}, implicit floor ${__c(impFloor)}, min ${valuation.minPriceChaos}c) = ${__c(finalChaos)}`);
  return {
    fairChaos: finalChaos,
    rawCraftChaos: Math.round(rawCraftChaos),
    demandFactor: +demandFactor.toFixed(3),
    bestPath: bestQuote.name,
    bestDetail: bestQuote.detail,
    localExileSteps: offLocalExileSteps(bestQuote.name),
    topPaths: allQuotes.slice(0, 3).map((q) => ({ ...q, costChaos: Math.round(q.costChaos) })),
    archetype: archName,
    archetypePop: archPop,
    targetMods,
    deadMods,
    baseFloorChaos: Math.round(baseFloor),
    implicitAddonChaos: Math.round(impRes.addonChaos),
    implicitMult: +impRes.mult.toFixed(2),
    divChaos,
    build,
    steps,
    ceiling,
    formula: __f
  };
}

// src/domain/timeless.ts
import { readFileSync as readFileSync12 } from "node:fs";
import { join as join13 } from "node:path";
var T = JSON.parse(readFileSync12(join13(DATA_DIR, "items", "timeless.json"), "utf8"));
var timelessJewels = T.jewels;
var timelessNodes = T.nodes;
var timelessByName = new Map(T.jewels.map((j) => [j.name, j]));
var byType = (rows) => {
  const m = /* @__PURE__ */ new Map();
  for (const r of rows) for (const t of r.types) {
    const k = `${r.version}|${t}`;
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(r);
  }
  return m;
};
var skillsBy = byType(T.skills);
var additionsBy = byType(T.additions);
var keystones = /* @__PURE__ */ new Map();
for (const s of T.skills) if (s.types.includes(4)) {
  const k = `${s.version}|${s.conqueror}|${s.conquerorVersion}`;
  if (!keystones.has(k)) keystones.set(k, s);
}
var u = (x) => x >>> 0;
var TinyMt32 = class {
  s = [1077108816, 3483595324, 1017929583, 932445695];
  constructor(graphId, seed) {
    const s = this.s;
    const alpha = (v) => u(Math.imul(u(v ^ v >>> 27), 1664525));
    const bravo = (v) => u(Math.imul(u(v ^ v >>> 27), 1566083941));
    let i = 1;
    for (let k = 0; k < 2; k++) {
      let r = alpha(u(s[i % 4] ^ s[(i + 1) % 4] ^ s[(i + 3) % 4]));
      s[(i + 1) % 4] = u(s[(i + 1) % 4] + r);
      r = u(r + (k === 0 ? graphId : seed) + i);
      s[(i + 2) % 4] = u(s[(i + 2) % 4] + r);
      s[i % 4] = r;
      i = (i + 1) % 4;
    }
    for (let k = 0; k < 5; k++) {
      let r = alpha(u(s[i % 4] ^ s[(i + 1) % 4] ^ s[(i + 3) % 4]));
      s[(i + 1) % 4] = u(s[(i + 1) % 4] + r);
      r = u(r + i);
      s[(i + 2) % 4] = u(s[(i + 2) % 4] + r);
      s[i % 4] = r;
      i = (i + 1) % 4;
    }
    for (let k = 0; k < 4; k++) {
      let r = bravo(u(s[i % 4] + s[(i + 1) % 4] + s[(i + 3) % 4]));
      s[(i + 1) % 4] = u(s[(i + 1) % 4] ^ r);
      r = u(r - i);
      s[(i + 2) % 4] = u(s[(i + 2) % 4] ^ r);
      s[i % 4] = r;
      i = (i + 1) % 4;
    }
    for (let k = 0; k < 8; k++) this.next();
  }
  next() {
    const s = this.s;
    let a = s[3];
    let b = u(u(u(s[0] & 2147483647) ^ s[1]) ^ s[2]);
    a = u(a ^ u(a << 1));
    b = u(b ^ u(b >>> 1 ^ a));
    s[0] = s[1];
    s[1] = s[2];
    s[2] = u(a ^ u(b << 10));
    s[3] = b;
    const m = u(-(b & 1));
    s[1] = u(s[1] ^ m & 2406486510);
    s[2] = u(s[2] ^ m & 4235788063);
  }
  uint() {
    this.next();
    const s = this.s;
    const b = u(s[0] + (s[2] >>> 8));
    const a = u(s[3] ^ b);
    return u(a ^ u(-(b & 1)) & 932445695);
  }
  single(exclusiveMax) {
    return exclusiveMax === 0 ? 0 : this.uint() % u(exclusiveMax);
  }
  range(min, max) {
    const a = u(min + 2147483648), b = u(max + 2147483648);
    return u(this.single(u(b - a + 1)) + a + 2147483648);
  }
};
var rollStats = (rng, keys, min, max, limit) => {
  const out = [];
  const n = Math.min(keys.length, min.length, max.length, limit);
  for (let i = 0; i < n; i++) out.push([keys[i], max[i] > min[i] ? rng.range(min[i], max[i]) | 0 : min[i]]);
  return out;
};
function pickAddition(rng, version, type) {
  const c = additionsBy.get(`${version}|${type}`);
  if (!c?.length) return null;
  let total = 0;
  for (const x of c) total = u(total + x.weight);
  if (total === 0) return null;
  let roll = rng.single(total);
  for (const x of c) {
    if (u(x.weight) > roll) return x;
    roll = u(roll - x.weight);
  }
  return null;
}
function rollAdditions(rng, version, type, min, max) {
  const count = max > min ? rng.range(min, max) : min;
  const out = [];
  for (let i = 0; i < count; i++) {
    let a = null;
    for (let t = 0; t < 64 && !a; t++) a = pickAddition(rng, version, type);
    if (!a) break;
    out.push(...rollStats(rng, a.stats, a.min, a.max, 2));
  }
  return out;
}
var additionRange = (v, type) => type === 1 ? [v.minAddSmallAttribute, v.maxAddSmallAttribute] : type === 3 ? [v.minAddNotable, v.maxAddNotable] : [v.minAddSmallNormal, v.maxAddSmallNormal];
function alternateOf(graphId, node, spec) {
  const v = T.versions[spec.version];
  if (!v) return null;
  const type = node.type;
  if (type === 4) {
    const k = keystones.get(`${spec.version}|${spec.conqueror}|${spec.conquerorVersion}`) ?? keystones.get(`${spec.version}|${spec.conqueror}|0`);
    if (!k?.stats.length) return null;
    return { replaces: true, name: k.name, stats: [[k.stats[0], k.min[0]]] };
  }
  const replace = type === 3 ? v.notableWeight >= 100 || v.notableWeight > 0 && new TinyMt32(graphId, spec.seed).range(0, 100) < v.notableWeight : type === 1 ? v.replaceSmallAttribute : v.replaceSmallNormal;
  const rng = new TinyMt32(graphId, spec.seed);
  if (type === 3) rng.range(0, 100);
  const [min, max] = additionRange(v, type);
  if (!replace) return { replaces: false, name: "", stats: rollAdditions(rng, spec.version, type, min, max) };
  const c = skillsBy.get(`${spec.version}|${type}`);
  if (!c?.length) return null;
  let picked = null, cum = 0;
  for (const x of c) {
    cum = u(cum + x.weight);
    if (cum > 0 && rng.single(cum) < u(x.weight)) picked = x;
  }
  if (!picked) return null;
  const stats = rollStats(rng, picked.stats, picked.min, picked.max, 4);
  stats.push(...rollAdditions(rng, spec.version, type, min + picked.randomMin, max + picked.randomMax));
  return { replaces: true, name: picked.name, stats };
}
function timelessTotals(nodes, spec) {
  const t = /* @__PURE__ */ new Map();
  for (const id of nodes) {
    const n = T.nodes[id];
    if (!n || n.type === 4) continue;
    const a = alternateOf(id, n, spec);
    if (!a) continue;
    if (a.replaces) for (const [s, v] of n.stats) t.set(s, (t.get(s) ?? 0) - v);
    for (const [s, v] of a.stats) t.set(s, (t.get(s) ?? 0) + v);
  }
  return t;
}
var D = JSON.parse(readFileSync12(join13(DATA_DIR, "timeless-demand.json"), "utf8"));
function timelessSpecOf(item) {
  const jewel = timelessByName.get(item.name);
  const m = item.mods?.find((x) => x.id.startsWith("UniqueJewelAlternateTreeInRadius"));
  if (!jewel || !m) return null;
  const c = jewel.conquerors.find((x) => x.index === m.values[2]) ?? jewel.conquerors[0];
  return { version: jewel.version, seed: m.values[1], conqueror: c.index, conquerorVersion: c.version, jewel, conquerorName: c.name };
}
function percentileOf(fit, p) {
  const Q = D.quantiles;
  if (fit <= p.q[0]) return Q[0] * (p.q[0] > 0 ? Math.max(0, fit) / p.q[0] : 0);
  for (let i = 1; i < Q.length; i++) if (fit <= p.q[i]) return Q[i - 1] + (Q[i] - Q[i - 1]) * (fit - p.q[i - 1]) / Math.max(1e-9, p.q[i] - p.q[i - 1]);
  return 1 - 0.5 / D.samples;
}
function seedScore(spec, d) {
  let score = 0, buyers = 0;
  let best = null;
  for (const p of d.profiles) {
    let fit = 0;
    for (const [s, v] of timelessTotals(p.nodes, spec)) if (d.weights[s]) fit += d.weights[s] * v / d.scale[s];
    const pct = percentileOf(fit, p);
    if (!best || pct > best.percentile) best = { socket: p.socket, percentile: +pct.toFixed(4), nodes: p.nodes };
    if (pct >= 0.95) buyers++;
    score += -Math.log10(Math.max(1e-6, 1 - pct));
  }
  return { score, buyers, best };
}
var SCORE_Q = [0.5, 0.6, 0.7, 0.8, 0.9, 0.95, 0.98, 0.99, 0.995, 0.998, 0.999];
function timelessValue(item, cfg = {}) {
  const spec = timelessSpecOf(item);
  if (!spec) return null;
  const d = D.jewels[spec.jewel.name];
  const M = cfg.maxSeedMult ?? 30, [lo, hi] = cfg.conqueror ?? [0.5, 1.6];
  const total = d ? Object.values(d.conquerors).reduce((a, x) => a + x, 0) : 0;
  const share = total >= 20 ? (d.conquerors[spec.conquerorName] ?? 0) / total : 1 / spec.jewel.conquerors.length;
  const conquerorFactor = Math.min(hi, Math.max(lo, Math.sqrt(share * spec.jewel.conquerors.length)));
  if (!d?.seedMatters || !d.scoreQ) return { factor: +conquerorFactor.toFixed(3), seedFactor: 1, conquerorFactor: +conquerorFactor.toFixed(3), conquerorShare: +share.toFixed(3), seedPercentile: null, buyers: 0, builds: d?.builds ?? 0, best: null };
  const { score, buyers, best } = seedScore(spec, d);
  const Q = SCORE_Q, q = d.scoreQ;
  let p = score <= q[0] ? 0.5 * score / Math.max(1e-9, q[0]) : 1 - 0.5 / 4e3;
  for (let i = 1; i < Q.length; i++) if (score > q[i - 1] && score <= q[i]) {
    p = Q[i - 1] + (Q[i] - Q[i - 1]) * (score - q[i - 1]) / Math.max(1e-9, q[i] - q[i - 1]);
    break;
  }
  const t = -Math.log10(Math.max(1e-6, 1 - p));
  const seedFactor = Math.pow(M, Math.min(1, Math.max(0, (t - 1) / 2)));
  return { factor: +(seedFactor * conquerorFactor).toFixed(3), seedFactor: +seedFactor.toFixed(3), conquerorFactor: +conquerorFactor.toFixed(3), conquerorShare: +share.toFixed(3), seedPercentile: +p.toFixed(4), buyers, builds: d.builds, best };
}

// src/domain/price-adjust.ts
var current2 = { groups: {}, items: {} };
function setPriceAdjust(a) {
  current2 = a;
}
function adjustFactor(item) {
  const own = current2.items[item.name.replace(/^Foulborn /, "")] ?? current2.items[item.baseType] ?? 1;
  return own * categoryFactor(current2.groups, item.category);
}

// src/domain/valuation.ts
var X = valuation;
function categoryFactor(table, category) {
  if (!table || !category) return 1;
  let best = "", v = 1;
  for (const [k, x] of Object.entries(table)) if ((category === k || category.startsWith(k + ".")) && k.length > best.length) {
    best = k;
    v = x;
  }
  return v;
}
function fairValueChaos(item, phase) {
  const f = adjustFactor(item);
  const v = rawFairValue(item, phase);
  return f === 1 ? v : Math.max(valuation.minPriceChaos, Math.round(v * f));
}
function rawFairValue(item, phase) {
  if (item.map) return Math.max(valuation.minPriceChaos, mapPrice(item, (u2) => rawFairValue(u2, phase), phase.leagueDay));
  if (item.misc) return Math.max(valuation.minPriceChaos, Math.round(miscPrice(item, phase.leagueDay) ?? valuation.minPriceChaos));
  if (item.rarity === "gem") return Math.max(valuation.minPriceChaos, Math.round((gemPriceAt(item, phase.leagueDay) ?? valuation.minPriceChaos) * league().priceFactor(item.name)));
  const uName = item.name.replace(/^Foulborn /, "");
  const early = item.rarity === "unique" ? league().uniquePremium(uName, phase.leagueDay) * uniqueUsePremium(uName, league().uniqueAvailability(uName, uniqueByName.get(uName)?.weight, phase.leagueDay), phase.leagueDay) : 1;
  if (item.rarity === "unique" && item.identified === false) {
    const typical = baseFairValue({ ...item, identified: void 0 }, phase) * league().priceFactor(item.name.replace(/^Foulborn /, "")) * early;
    return Math.max(valuation.minPriceChaos, Math.round(typical * (curation.gambleFactor ?? 1)));
  }
  if (item.rarity === "rare" && item.identified === false) {
    const b = basePriceAt(item.baseType, Object.keys(item.influences ?? {}), item.ilvl, phase.leagueDay);
    if (b != null) return Math.max(valuation.minPriceChaos, Math.round(b * (X.unidRareFactor ?? 1)));
    return Math.max(valuation.minPriceChaos, Math.round(baseFairValue({ ...item, rarity: "normal", mods: [] }, phase) * (X.unidRareFactor ?? 1)));
  }
  const scale = item.rarity === "unique" ? league().priceFactor(item.name.replace(/^Foulborn /, "")) * early : league().categoryFactor(item.category);
  const base = baseFairValue(item, phase) * scale;
  const own = item.rarity === "unique" ? uniqueCopyValue(item, base, phase) : base;
  return Math.max(valuation.minPriceChaos, Math.round(valueWithReasons(item, own) * (item.special?.factor ?? 1)));
}
function uniqueCopyValue(item, typical, phase) {
  let v = typical * rollFactor(item, typical) * corruptionFactor(item) * (timelessValue(item, X.timeless)?.factor ?? 1);
  v += linkValue(item, phase);
  return v;
}
function rollQuality(item) {
  const name = item.name.replace(/^Foulborn /, "");
  const u2 = catalogUniques.find((x) => x.name === name && x.base === item.baseType);
  if (!u2) return null;
  const ranges = /* @__PURE__ */ new Map();
  for (const r of [...u2.implicits, ...u2.mods]) ranges.set(r.mod, r.ranges);
  for (const g of u2.groups ?? []) for (const o of g.options) ranges.set(o.mod, void 0);
  let sum2 = 0, n = 0;
  for (const m of [...item.implicits ?? [], ...item.mods ?? []]) {
    if (m.mutated || !ranges.has(m.id) || m.id.startsWith("UniqueJewelAlternateTreeInRadius")) continue;
    const r = ranges.get(m.id), def = catalogMods.get(m.id);
    m.values.forEach((v, i) => {
      const x = r?.[String(i)] ?? (def?.stats[i] ? [def.stats[i].min, def.stats[i].max] : void 0);
      if (!x) return;
      const lo = Math.min(x[0], x[1]), hi = Math.max(x[0], x[1]);
      if (hi - lo < 1 || hi <= 0) return;
      sum2 += Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
      n++;
    });
  }
  return n ? sum2 / n : null;
}
function rollFactor(item, typical) {
  const R = X.uniqueRolls;
  if (!R || typical < (R.minChaos ?? 0)) return 1;
  const q = rollQuality(item);
  if (q == null) return 1;
  const pts = R.points;
  let f = pts[pts.length - 1][1];
  for (let i = 1; i < pts.length; i++) if (q <= pts[i][0]) {
    const [a, fa] = pts[i - 1], [b, fb] = pts[i];
    f = fa + (fb - fa) * (q - a) / Math.max(b - a, 1e-9);
    break;
  }
  const weight = Math.min(1, Math.max(0, (Math.log(typical) - Math.log(R.minChaos ?? 1)) / Math.max(1e-9, Math.log(R.fullChaos ?? 100) - Math.log(R.minChaos ?? 1))));
  return 1 + (f - 1) * weight;
}
function corruptionFactor(item) {
  if (!item.corrupted) return 1;
  const C = X.corruptionImplicits;
  if (!C) return 1;
  const name = item.name.replace(/^Foulborn /, "");
  const u2 = catalogUniques.find((x) => x.name === name && x.base === item.baseType);
  if (u2?.corrupted) return 1;
  const own = new Set(u2?.implicits.map((r) => r.mod) ?? []);
  const corruption = (item.implicits ?? []).filter((m) => !own.has(m.id));
  if (!corruption.length) return C.none ?? 1;
  let f = 1;
  for (const m of corruption) {
    const text = m.lines.map((l) => l.text).join(" ");
    const hit = C.rules.find((r) => new RegExp(r.match, "i").test(text));
    f *= hit?.factor ?? C.other ?? 1;
  }
  return f * (item.doubleCorrupted ? C.double ?? 1 : 1);
}
function linkValue(item, phase) {
  const L = X.uniqueLinks;
  const most = Math.max(0, ...(item.sockets ?? []).map((g) => g.length));
  const v = L?.[String(most)];
  return v ? v * phase.priceScale : 0;
}
function baseFairValue(item, phase) {
  if (item.rarity === "unique" && /^Forbidden (Flame|Flesh)$/.test(item.name) && item.variant) {
    const p = forbiddenPriceAt(item.name, item.variant, phase.leagueDay);
    if (p != null) return Math.max(valuation.minPriceChaos, Math.round(p));
  }
  if (item.rarity === "unique") {
    const legacy = findUnique(item.name, item.baseType, item.variant);
    const radius = X.uniqueSmoothingDays ?? 0;
    const ninjaPrice = legacy ? smoothedAt(legacy.prices, phase.leagueDay, radius) : uniquePriceAt(item.name, item.baseType, phase.leagueDay, [...item.implicits ?? [], ...item.mods ?? []].flatMap((m) => m.lines.map((l) => l.text)), radius);
    const range = X.uniqueRangesDiv?.[item.name];
    const r = range?.[phase.rangeId ?? phase.id] ?? range?.all;
    const divChaos = seriesAt(ninja?.currency.divine, phase.leagueDay) ?? 180;
    const floor = r?.[0] != null ? r[0] * divChaos : 0;
    const ceil = r?.[1] != null ? r[1] * divChaos : Infinity;
    if (ninjaPrice != null || floor) return Math.max(valuation.minPriceChaos, Math.round(Math.min(ceil, Math.max(ninjaPrice ?? 0, floor))));
    const w = uniqueByName.get(item.name)?.weight ?? 0.02;
    return Math.max(valuation.minPriceChaos, Math.round(Math.min(X.unpricedUniqueCapChaos ?? 300, 1.5 / Math.pow(w, 1.1)) * phase.priceScale));
  }
  if (item.slot === "unique") return valuation.minPriceChaos;
  return estimateCostToRecreate(item, phase).fairChaos;
}

// src/domain/generator.ts
import { randomUUID as randomUUID4 } from "node:crypto";

// src/domain/rng.ts
var Rng = class {
  s;
  constructor(seed) {
    this.s = seed >>> 0;
  }
  /** The generator's position: `new Rng(r.state)` continues exactly where `r` is (saved with the Market Stock). */
  get state() {
    return this.s >>> 0;
  }
  next() {
    let t = this.s += 1831565813;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }
  int(min, max) {
    return min + Math.floor(this.next() * (max - min + 1));
  }
  pick(arr) {
    return arr[Math.floor(this.next() * arr.length)];
  }
  weighted(items, weight) {
    const total = items.reduce((s, i) => s + weight(i), 0);
    if (total <= 0) return void 0;
    let r = this.next() * total;
    for (const i of items) {
      r -= weight(i);
      if (r <= 0) return i;
    }
    return items[items.length - 1];
  }
  /** Exponentially distributed sample with the given mean. */
  exp(mean) {
    return -Math.log(1 - this.next()) * mean;
  }
  /** Log-normal factor around 1. */
  logNormal(sigma) {
    const u2 = 1 - this.next(), v = this.next();
    return Math.exp(sigma * Math.sqrt(-2 * Math.log(u2)) * Math.cos(2 * Math.PI * v));
  }
};
var AliasTable = class {
  constructor(items, weights) {
    this.items = items;
    const n = items.length, total = weights.reduce((a, b) => a + Math.max(0, b), 0);
    this.prob = new Float64Array(n);
    this.alias = new Int32Array(n);
    this.empty = !(total > 0);
    if (this.empty) return;
    const p = weights.map((w) => Math.max(0, w) * n / total), small = [], large = [];
    p.forEach((x, i) => (x < 1 ? small : large).push(i));
    while (small.length && large.length) {
      const s = small.pop(), l = large.pop();
      this.prob[s] = p[s];
      this.alias[s] = l;
      p[l] += p[s] - 1;
      (p[l] < 1 ? small : large).push(l);
    }
    for (const i of [...small, ...large]) this.prob[i] = 1;
  }
  items;
  prob;
  alias;
  empty;
  sample(rng) {
    if (this.empty) return void 0;
    const x = rng.next() * this.items.length, i = Math.floor(x);
    return this.items[x - i < this.prob[i] ? i : this.alias[i]];
  }
};

// src/domain/generator.ts
var wordWeight = (w, tags) => w.spawn?.find(([t]) => tags.includes(t))?.[1] ?? 0;
var nameWords = /* @__PURE__ */ new Map();
function rareName(rng, base) {
  let lists = nameWords.get(base.id);
  if (!lists) {
    lists = [1, 2].map((l) => rareWords.filter((w) => w.list === l && wordWeight(w, base.tags) > 0));
    nameWords.set(base.id, lists);
  }
  const a = rng.weighted(lists[0], (w) => wordWeight(w, base.tags)), b = rng.weighted(lists[1], (w) => wordWeight(w, base.tags));
  return a && b ? a.text + b.text : base.name;
}
var CATEGORY_WEIGHT = {
  "armour.chest": 10,
  "armour.boots": 10,
  "armour.gloves": 10,
  "armour.helmet": 10,
  "armour.shield": 6,
  "armour.quiver": 3,
  "accessory.amulet": 8,
  "accessory.ring": 12,
  "accessory.belt": 8,
  "accessory.trinket": 1,
  jewel: 8,
  "jewel.abyss": 3,
  "jewel.cluster": 4,
  flask: 4,
  tincture: 1
};
var WEAPON_WEIGHT = 1.5;
function slotOf(category) {
  const m = {
    "armour.boots": "boots",
    "armour.gloves": "gloves",
    "armour.helmet": "helmet",
    "armour.chest": "body",
    "armour.shield": "shield",
    "armour.quiver": "quiver",
    "accessory.amulet": "amulet",
    "accessory.ring": "ring",
    "accessory.belt": "belt",
    "accessory.trinket": "trinket",
    flask: "flask",
    tincture: "flask"
  };
  if (m[category]) return m[category];
  if (category.startsWith("jewel")) return "jewel";
  return "weapon";
}
var byCategory = /* @__PURE__ */ new Map();
for (const b of catalogBases) {
  if (b.rare === false) continue;
  if (!byCategory.has(b.category)) byCategory.set(b.category, []);
  byCategory.get(b.category).push(b);
}
var categories = [...byCategory.keys()].filter((c) => c !== "map");
var bias = null;
function setGenerationBias(b) {
  bias = b;
}
var rollingSlot = "";
var categoryTables = /* @__PURE__ */ new WeakMap();
function categoryTable(phase) {
  const v = bias?.version ?? -1, hit = categoryTables.get(phase);
  if (hit && hit.version === v) return hit.table;
  const table = new AliasTable(categories, categories.map((c) => (CATEGORY_WEIGHT[c] ?? (c.startsWith("weapon") ? WEAPON_WEIGHT : 0)) * categoryFactor(phase.categorySupply, c) * (bias?.slotWeight(slotOf(c)) ?? 1)));
  categoryTables.set(phase, { version: v, table });
  return table;
}
function rollMod(rng, def, kind, tier, effect = 0) {
  const values = def.stats.map((s) => rng.int(Math.min(s.min, s.max), Math.max(s.min, s.max)));
  const t = tier?.tier ?? def.tier, tc = tier?.tier ? tier.tierCount : def.tierCount;
  return { id: def.id, name: def.name, kind, tier: t, ...tc ? { tierCount: tc } : {}, level: def.level, values, lines: sectionLines(renderMod(def, withEffect(values, effect)), kind) };
}
var rollAffix = (rng, e, rules) => {
  const prefix = e.def.generation === 1;
  return rollMod(rng, e.def, prefix ? "prefix" : "suffix", e, prefix ? rules.prefixEffect : rules.suffixEffect);
};
function sectionLines(lines, kind) {
  return lines.map((l) => {
    if (!l.trade) return l;
    if (kind === "implicit" && l.trade.startsWith("explicit.")) return { ...l, trade: "implicit" + l.trade.slice(8) };
    if (kind !== "implicit" && l.trade.startsWith("implicit.")) return { ...l, trade: "explicit" + l.trade.slice(8) };
    return l;
  });
}
var poolCache = /* @__PURE__ */ new Map();
var poolOf = (key, ilvl) => {
  if (!key) return [];
  const k = key + "|" + ilvl;
  let p = poolCache.get(k);
  if (!p) {
    p = (pools[key] ?? []).map((e) => ({ def: catalogMods.get(e.mod), weight: e.weight, tier: e.tier, tierCount: e.tierCount })).filter((e) => e.def && e.def.level <= ilvl && (e.def.generation === 1 || e.def.generation === 2));
    poolCache.set(k, p);
  }
  return p;
};
var weightsBias = null;
var weightsVersion = -1;
var weightsBySlot = /* @__PURE__ */ new Map();
function poolWeights(pool) {
  const version = bias ? bias.version : -1;
  if (bias !== weightsBias || version !== weightsVersion) {
    weightsBySlot.clear();
    weightsBias = bias;
    weightsVersion = version;
  }
  const slot = bias ? rollingSlot : "";
  let bySlot = weightsBySlot.get(slot);
  if (!bySlot) weightsBySlot.set(slot, bySlot = /* @__PURE__ */ new WeakMap());
  let w = bySlot.get(pool);
  if (!w) {
    w = new Float64Array(pool.length);
    for (let i = 0; i < pool.length; i++) w[i] = bias ? pool[i].weight * bias.affixWeight(rollingSlot, pool[i].def) : pool[i].weight;
    bySlot.set(pool, w);
  }
  return w;
}
var openBuf = new Uint8Array(512);
function pickAffix(rng, pool, mods, families, cap) {
  let pre = 0;
  for (const m of mods) if (m.kind === "prefix") pre++;
  const suf = mods.length - pre;
  const w = poolWeights(pool);
  if (openBuf.length < pool.length) openBuf = new Uint8Array(pool.length * 2);
  const open = openBuf;
  let total = 0;
  for (let i = 0; i < pool.length; i++) {
    const d = pool[i].def;
    const fits = !d.families.some((f) => families.has(f)) && (d.generation === 1 ? pre < cap.pre : suf < cap.suf);
    open[i] = fits ? 1 : 0;
    if (fits) total += w[i];
  }
  if (total <= 0) return void 0;
  let r = rng.next() * total, last;
  for (let i = 0; i < pool.length; i++) {
    if (!open[i]) continue;
    last = pool[i];
    r -= w[i];
    if (r <= 0) return last;
  }
  return last;
}
var rareAffixCount = (rng, jewel) => jewel ? rng.next() < 0.65 ? 3 : 4 : rng.weighted([4, 5, 6], (n) => n === 4 ? 8 : n === 5 ? 3 : 1);
var rollScore = (mods) => mods.reduce((s, m) => s + (m.tierCount ? (m.tierCount - m.tier + 1) / m.tierCount : 0.5), 0);
var asSection = (m, section) => ({ ...m, lines: m.lines.map((l) => l.trade ? { ...l, trade: section + l.trade.slice(l.trade.indexOf(".")) } : l) });
var SOCKET_WEIGHTS = { six: [50, 120, 100, 30, 5, 1], four: [100, 90, 80, 30] };
var SOCKET_ILVL = [1, 1, 2, 25, 35, 50];
function rollSockets(rng, base, ilvl) {
  if (!base.sockets) return void 0;
  const max = Math.min(base.sockets, base.w * base.h, 6);
  const table = max === 4 ? SOCKET_WEIGHTS.four : SOCKET_WEIGHTS.six;
  const n = rng.weighted([...Array(max).keys()].map((i) => i + 1).filter((k) => SOCKET_ILVL[k - 1] <= ilvl), (k) => table[k - 1] ?? 0) ?? 1;
  const nonWhite = Math.min(0.6, 0.05 + 25e-4 * Math.min(Math.max(ilvl, 0), 100));
  const r = base.req.str + 12, g = base.req.dex + 12, b = base.req.int + 12;
  const colour = () => {
    if (rng.next() >= nonWhite) return "W";
    const v = rng.next() * (r + g + b);
    return v < r ? "R" : v < r + g ? "G" : "B";
  };
  const groups = [];
  let cur = "";
  for (let i = 0; i < n; i++) {
    cur += colour();
    if (i < n - 1 && rng.next() < 0.5) {
      groups.push(cur);
      cur = "";
    }
  }
  groups.push(cur);
  return groups;
}
var G = generation;
function generateItem(rng, phase, forced) {
  const category = forced?.category ?? categoryTable(phase).sample(rng);
  rollingSlot = slotOf(category);
  const ilvl = forced?.ilvl ?? rng.int(phase.minIlvl, phase.maxIlvl);
  const candidates = byCategory.get(category).filter((b) => b.dropLevel <= ilvl);
  const scarcity = (b) => {
    const min = specialsTable.premiumBases[b.name]?.minDivines;
    const p = basePriceAt(b.name, [], 84, phase.leagueDay) ?? (min ? min * (seriesAt(ninja?.currency.divine, phase.leagueDay) ?? 193) : null);
    return (p && p > 20 ? Math.sqrt(20 / p) : 1) * listWeight(b.name);
  };
  const base = (forced?.base ? baseByName.get(forced.base) : void 0) ?? rng.weighted(candidates.length ? candidates : byCategory.get(category), (b) => forced ? (b.dropLevel >= 60 ? b.dropLevel ** 2 : 1) * scarcity(b) : (1 + b.dropLevel / 10) * scarcity(b));
  const craft = phase.craftScale ?? 1;
  const flask = category === "flask" || category === "tincture";
  const plain = forced ? void 0 : flask || category.startsWith("jewel") ? "rare" : rng.weighted(["rare", "magic", "normal"], (r) => r === "magic" ? G.magicChance : r === "normal" ? G.normalChance : 1 - G.magicChance - G.normalChance);
  if (plain && plain !== "rare" && rng.next() < 0.7) return generateItem(rng, phase, { category, ilvl: rng.int(Math.max(ilvl, 82), 86), normal: plain === "normal", magic: plain === "magic" });
  const normal = forced ? forced.normal : plain === "normal", magic = forced ? forced.magic : flask || plain === "magic";
  let implicits = base.implicits.map((id) => catalogMods.get(id)).filter((d) => !!d).map((d) => rollMod(rng, d, "implicit"));
  const mods = [];
  const families = /* @__PURE__ */ new Set();
  const rules = affixRules(base.implicits);
  const add = (e) => {
    if (!e) return false;
    e.def.families.forEach((f) => families.add(f));
    mods.push(rollAffix(rng, e, rules));
    return true;
  };
  const jewel = category.startsWith("jewel");
  const side = jewel || category === "accessory.trinket" ? 2 : Infinity;
  const cap = { pre: Math.min(side, rules.prefixes), suf: Math.min(side, rules.suffixes) };
  const magicCap = { pre: Math.min(1, cap.pre), suf: Math.min(1, cap.suf) };
  const enchants = [];
  let theme;
  let notableCap = Infinity;
  if (base.cluster) {
    const c = base.cluster;
    theme = rng.weighted(c.themes, (t) => G.clusterThemes?.[t.tag] ?? 1);
    notableCap = c.size === "Small" ? 1 : c.size === "Medium" ? 2 : 3;
    const n = rng.weighted([...Array(c.max - c.min + 1).keys()].map((i) => c.min + i), (k) => k === c.min ? 3 : k === c.max ? 2 : 1);
    enchants.push({ id: "JewelExpansionPassiveNodes", name: "", kind: "implicit", tier: 0, level: 1, values: [theme.row, n], lines: [
      { text: `Adds ${n} Passive Skills`, ...c.passivesTrade ? { trade: c.passivesTrade, value: n } : {} },
      ...theme.lines.map((l, i) => ({ text: l, ...i === 0 && theme.trade ? { trade: theme.trade, value: 1 } : {} }))
    ] });
    const sockets = c.size === "Large" ? 2 : c.size === "Medium" ? 1 : 0;
    if (sockets && c.socketMod) enchants.push({ id: c.socketMod, name: "", kind: "implicit", tier: 0, level: 1, values: [sockets], lines: [
      { text: sockets === 1 ? "1 Added Passive Skill is a Jewel Socket" : `${sockets} Added Passive Skills are Jewel Sockets`, ...c.socketsTrade ? { trade: c.socketsTrade, value: sockets } : {} }
    ] });
  }
  let pool = poolOf(theme?.pool ?? base.pool, ilvl);
  let influences;
  const infNames = Object.keys(base.influence ?? {});
  if (!magic && !normal && infNames.length && rng.next() < G.influenceChance * craft) {
    const inf = rng.weighted(infNames, (n) => G.influences[n] ?? 1);
    const extra = poolOf(base.influence[inf], ilvl);
    influences = { [inf]: true };
    pool = pool.concat(extra);
    const others = infNames.filter((n) => n !== inf);
    if (others.length && rng.next() < G.doubleInfluenceChance) {
      const inf2 = rng.weighted(others, (n) => G.influences[n] ?? 1);
      const extra2 = poolOf(base.influence[inf2], ilvl);
      if (add(pickAffix(rng, extra, mods, families, cap)) && add(pickAffix(rng, extra2, mods, families, cap))) {
        influences[inf2] = true;
        pool = pool.concat(extra2);
      } else {
        mods.length = 0;
        families.clear();
      }
    }
  }
  if (!normal) {
    const bias2 = Math.max(0, phase.qualityBias ?? 0);
    const tries = 1 + Math.floor(bias2) + (rng.next() < bias2 % 1 ? 1 : 0);
    let best;
    for (let t = 0; t < tries; t++) {
      const ms = mods.slice(), fams = new Set(families);
      const push = (e) => {
        if (!e) return false;
        e.def.families.forEach((f) => fams.add(f));
        ms.push(rollAffix(rng, e, rules));
        return true;
      };
      if (magic) {
        const count = rng.int(1, 2);
        while (ms.length < count && push(pickAffix(rng, pool, ms, fams, magicCap))) {
        }
      } else {
        const count = Math.min(rareAffixCount(rng, jewel), cap.pre + cap.suf);
        const open = () => ms.filter((m) => m.id.startsWith("AfflictionNotable")).length >= notableCap ? pool.filter((e) => !e.def.id.startsWith("AfflictionNotable")) : pool;
        while (ms.length < count && push(pickAffix(rng, open(), ms, fams, cap))) {
        }
      }
      const score = rollScore(ms);
      if (!best || score > best.score) best = { mods: ms, families: fams, score };
    }
    mods.splice(0, mods.length, ...best.mods);
    families.clear();
    best.families.forEach((f) => families.add(f));
  }
  let veiled = false;
  if (!magic && !normal && !jewel && mods.length && rng.next() < G.veiledChance * craft) {
    const i = rng.int(0, mods.length - 1), gen = mods[i].kind === "prefix" ? 1 : 2;
    const v = rng.weighted(veiledMods.filter((x) => x.generation === gen), (x) => /^Veiled(Prefix|Suffix)$/.test(x.id) ? G.veiledGenericWeight ?? 10 : 1);
    mods[i] = {
      id: v.id,
      name: v.name,
      kind: mods[i].kind,
      tier: 0,
      level: 60,
      values: [1],
      veiled: true,
      lines: [{ text: gen === 1 ? "Veiled Prefix" : "Veiled Suffix", ...v.trade ? { trade: v.trade, value: 1 } : {} }]
    };
    veiled = true;
  }
  let fractured = false;
  if (!magic && !normal && !influences && mods.length >= 4 && mods.some((m) => !m.veiled) && rng.next() < G.fracturedChance * craft) {
    const i = rng.pick(mods.map((m, k) => m.veiled ? -1 : k).filter((k) => k >= 0));
    mods[i] = { ...asSection(mods[i], "fractured"), fractured: true };
    fractured = true;
  }
  if (!magic && !normal && mods.length < cap.pre + cap.suf && rng.next() < G.craftedChance * craft) {
    const all = poolOf(base.crafted, ilvl), unveiled = rng.next() < (G.unveiledShare ?? 0.2);
    const crafted = all.filter((e2) => e2.def.tags.includes("unveiled_mod") === unveiled);
    const e = pickAffix(rng, crafted.length ? crafted : all, mods, families, cap);
    if (e) {
      e.def.families.forEach((f) => families.add(f));
      mods.push({ ...asSection(rollAffix(rng, { def: e.def, weight: e.weight }, rules), "crafted"), crafted: true });
    }
  }
  mods.sort((a, b) => a.kind === b.kind ? 0 : a.kind === "prefix" ? -1 : 1);
  let corrupted = false, doubleCorrupted = false;
  let eldritch = false;
  if (!magic && !normal && !influences && !rules.locked && base.eldritch && rng.next() < G.eldritchChance * craft) {
    const of = (gen) => rng.weighted(
      (pools[base.eldritch] ?? []).map((x) => ({ def: catalogMods.get(x.mod), weight: x.weight })).filter((x) => x.def && x.def.generation === gen && x.def.level <= ilvl),
      (x) => x.weight * (x.def.tier === 1 ? 1 + phase.qualityBias : 1)
    );
    const picks = [of(28), of(29)].filter((x) => !!x);
    if (picks.length) {
      implicits = picks.map((x) => rollMod(rng, x.def, "implicit"));
      eldritch = true;
    }
  }
  let synthesised = false;
  if (!magic && !normal && !influences && !eldritch && !fractured && !rules.locked && base.synth && rng.next() < G.synthesisedChance * craft) {
    const left = (pools[base.synth] ?? []).map((x) => ({ def: catalogMods.get(x.mod), weight: x.weight })).filter((x) => x.def);
    const picked = [], fams = /* @__PURE__ */ new Set();
    for (let n = rng.weighted([1, 2, 3], (k) => 4 - k); n > 0; n--) {
      const e = rng.weighted(left.filter((x) => !x.def.families.some((f) => fams.has(f)) && !picked.some((p) => p.id === x.def.id)), (x) => x.weight);
      if (!e) break;
      e.def.families.forEach((f) => fams.add(f));
      picked.push(rollMod(rng, e.def, "implicit"));
    }
    if (picked.length) {
      implicits = picked;
      synthesised = true;
    }
  }
  if (!magic && !normal && base.enchant && rng.next() < G.enchantChance * craft) {
    const e = rng.weighted((pools[base.enchant] ?? []).map((x) => ({ def: catalogMods.get(x.mod), weight: x.weight })).filter((x) => x.def && x.def.lines.length && x.def.lines.every((l) => l.trade.every(Boolean))), (x) => x.weight);
    if (e) enchants.push(rollMod(rng, e.def, "implicit"));
  }
  if (!magic && !normal && base.rune && rng.next() < (G.runeEnchantChance ?? 0) * craft) {
    const e = rng.weighted((pools[base.rune] ?? []).map((x) => ({ def: catalogMods.get(x.mod), weight: x.weight })).filter((x) => x.def && x.def.lines.length && x.def.lines.every((l) => l.trade.every(Boolean))), (x) => x.weight);
    if (e) enchants.push(rollMod(rng, e.def, "implicit"));
  }
  if (base.alwaysCorrupted) corrupted = true;
  else if (!magic && !normal && rng.next() < G.corruptedChance * craft) {
    corrupted = true;
    if (!rules.locked && rng.next() < G.corruptImplicitChance) {
      const e = rng.weighted((base.corrupted ? pools[base.corrupted] ?? [] : []).map((x) => ({ def: catalogMods.get(x.mod), weight: x.weight })).filter((x) => x.def), (x) => x.weight);
      if (e) implicits = [rollMod(rng, e.def, "implicit")];
      if (e && rng.next() < (G.rareDoubleCorruptChance ?? 0)) {
        const pool2 = (base.corrupted ? pools[base.corrupted] ?? [] : []).map((x) => ({ def: catalogMods.get(x.mod), weight: x.weight })).filter((x) => x.def && x.def.id !== e.def.id && !x.def.families.some((f) => e.def.families.includes(f)));
        const e2 = rng.weighted(pool2, (x) => x.weight);
        if (e2) {
          implicits = [...implicits, rollMod(rng, e2.def, "implicit")];
          doubleCorrupted = true;
        }
      }
    }
  }
  const reqLevel = Math.max(base.dropLevel, ...mods.map((m) => Math.floor(m.level * 0.8)));
  const scale = base.dropLevel ? reqLevel / base.dropLevel : 1;
  const item = {
    id: randomUUID4(),
    name: normal ? base.name : magic ? [mods.find((m) => m.kind === "prefix")?.name, base.name, mods.find((m) => m.kind === "suffix")?.name].filter(Boolean).join(" ") : rareName(rng, base),
    baseType: base.name,
    class: base.class,
    category,
    slot: slotOf(category),
    rarity: normal ? "normal" : magic ? "magic" : "rare",
    ilvl,
    w: base.w,
    h: base.h,
    meta: false,
    icon: base.icon,
    implicits,
    mods,
    ...influences ? { influences } : {},
    ...fractured ? { fractured } : {},
    ...corrupted ? { corrupted } : {},
    ...doubleCorrupted ? { doubleCorrupted } : {},
    ...eldritch ? { eldritch } : {},
    ...synthesised ? { synthesised } : {},
    ...veiled ? { veiled } : {},
    ...enchants.length ? { enchants } : {},
    quality: base.quality ? rng.weighted([0, 5, 10, 15, 20], (q) => q === 0 ? 4 : q === 20 ? 2 : 1) : void 0,
    sockets: rollSockets(rng, base, ilvl),
    ...base.armour ? { basePercentile: rng.int(0, 100) } : {},
    req: { level: reqLevel, str: Math.round(base.req.str * scale), dex: Math.round(base.req.dex * scale), int: Math.round(base.req.int * scale) }
  };
  if (!magic && !normal && !jewel && !corrupted && ilvl >= 68 && rng.next() < (G.recombinedChance ?? 0) * craft) recombine(rng, item);
  if (!magic && !normal && !fractured && !synthesised && !veiled && !corrupted && !jewel && ilvl >= 82 && rng.next() < (G.unidRareChance ?? 0)) item.identified = false;
  if (!magic && !normal && !corrupted && item.identified !== false) {
    if (rng.next() < (G.mirroredRareChance ?? 0)) item.mirrored = true;
    else if (rng.next() < (G.splitRareChance ?? 0) * craft) item.split = true;
  }
  rollCollectorValue(rng, item);
  item.props = computeProps(item, base);
  item.stats = computeStats(item);
  return item;
}
function recombinatorMods(base, category) {
  if (!base || !category) return [];
  const r = base.req, attr = r.str >= r.dex && r.str >= r.int ? "str" : r.dex >= r.int ? "dex" : "int";
  const two = /two|2h|bow|staff|warstaff/i.test(category) || (base.w ?? 1) * (base.h ?? 1) >= 8 && category.startsWith("weapon");
  return [...catalogMods.values()].filter((m) => {
    const c = m.recombinator;
    if (!c) return false;
    const [cat, need] = c.split(":");
    if (cat === "weapon.one") return category.startsWith("weapon") && !two;
    if (cat === "weapon.two") return category.startsWith("weapon") && two;
    return cat === category && (!need || need === attr);
  });
}
function recombine(rng, item) {
  const rules = rulesOf(item);
  const opts = recombinatorMods(baseByName.get(item.baseType), item.category).filter((m) => (m.generation === 1 ? rules.prefixes : rules.suffixes) > 0);
  const def = opts.length ? rng.pick(opts) : void 0;
  return def ? withMod(rng, item, def.id) : null;
}
var INFLUENCE_WORDS = [
  ["shaper", /shap/i],
  ["elder", /elder/i],
  ["crusader", /crusader|conquest/i],
  ["redeemer", /redeemer|eyrie/i],
  ["hunter", /hunter|basilisk/i],
  ["warlord", /warlord/i]
];
var influenceOf = (name) => INFLUENCE_WORDS.find(([, re]) => re.test(name))?.[0];
var elevatedBy;
function elevatedFor(modId) {
  if (!elevatedBy) {
    elevatedBy = /* @__PURE__ */ new Map();
    for (const m of catalogMods.values()) for (const id of m.elevates ?? []) {
      const l = elevatedBy.get(id) ?? [];
      l.push(m);
      elevatedBy.set(id, l);
    }
  }
  return elevatedBy.get(modId) ?? [];
}
function elevate(rng, item, n) {
  const rules = rulesOf(item);
  let done = 0;
  const open = () => (item.mods ?? []).filter((m) => !m.fractured && !m.crafted && !catalogMods.get(m.id)?.tags.includes("elevated") && elevatedFor(m.id).some((e) => influenceOf(e.name) === influenceOf(m.name)));
  for (let c = open(); done < n && c.length; c = open()) {
    const m = rng.pick(c);
    const e = rng.pick(elevatedFor(m.id).filter((x) => influenceOf(x.name) === influenceOf(m.name)));
    item.mods[item.mods.indexOf(m)] = rollMod(rng, e, m.kind, { tier: 1, tierCount: 1 }, effectOf(rules, m.kind));
    done++;
  }
  if (done) refresh(item);
  return done;
}
function addMovementSpeed(rng, item) {
  const base = baseByName.get(item.baseType);
  const e = rng.weighted(poolOf(base?.pool, item.ilvl).filter((x) => x.def.id.startsWith("MovementVelocity")), (x) => x.weight);
  return e ? withMod(rng, item, e.def.id) : null;
}
var rulesOf = (item) => affixRules(baseByName.get(item.baseType)?.implicits ?? []);
function rerender(m, values, rules) {
  const def = catalogMods.get(m.id);
  if (!def) return null;
  const shown = rules && m.kind !== "implicit" ? withEffect(values, effectOf(rules, m.kind)) : values;
  const sec = m.lines.find((l) => l.trade)?.trade?.split(".")[0];
  const lines = sectionLines(renderMod(def, shown), m.kind);
  return sec && sec !== "explicit" && sec !== "implicit" ? lines.map((l) => l.trade ? { ...l, trade: sec + l.trade.slice(l.trade.indexOf(".")) } : l) : lines;
}
function rollUnique(rng, u2, phase, foulborn = false) {
  const ranged = (r, kind) => {
    const def = catalogMods.get(r.mod);
    if (!def) return null;
    if (!r.ranges) return rollMod(rng, def, kind);
    const values = def.stats.map((s, i) => {
      const x = r.ranges[i] ?? [s.min, s.max];
      return rng.int(Math.min(x[0], x[1]), Math.max(x[0], x[1]));
    });
    return { id: def.id, name: def.name, kind, tier: 0, level: def.level, values, lines: sectionLines(renderMod(def, values), kind) };
  };
  const implicits = u2.implicits.map((r) => ranged(r, "implicit")).filter((m) => !!m);
  const mods = u2.mods.map((r) => ranged(r, "prefix")).filter((m) => !!m);
  const ilvl = Math.max(u2.level, rng.int(phase.minIlvl, phase.maxIlvl));
  for (const g of u2.groups ?? []) {
    const left = g.options.slice();
    const count = g.highLevel && ilvl >= g.highLevel ? g.highCount ?? g.count : g.count;
    for (let i = 0; i < count && left.length; i++) {
      const o = rng.weighted(left, (x) => x.weight) ?? rng.pick(left);
      left.splice(left.indexOf(o), 1);
      const m = ranged({ mod: o.mod }, "prefix");
      if (m) mods.push(m);
    }
  }
  let variant = "";
  if (u2.variants?.length) {
    const v = rng.weighted(u2.variants, (x) => x.weight) ?? rng.pick(u2.variants);
    variant = v.name;
    for (const x of v.mods) {
      const m = ranged(typeof x === "string" ? { mod: x } : x, "prefix");
      if (m) mods.push(m);
    }
  }
  if (u2.name === "Forbidden Flame" || u2.name === "Forbidden Flesh") {
    const priced = new Set(forbiddenNotables(u2.name));
    const options = ascendancyNotables.filter((p) => priced.has(p.name));
    const n = options.length ? rng.pick(options) : null;
    const i = mods.findIndex((m) => catalogMods.get(m.id)?.stats.some((st) => /^unique_jewel_grants_notable_hash_part_[12]$/.test(st.id)));
    if (n && i >= 0) {
      const def = catalogMods.get(mods[i].id);
      mods[i] = { ...mods[i], values: [n.hash], lines: sectionLines(renderMod(def, [n.hash]), "prefix") };
      variant = n.name;
    }
  }
  const mutated = foulborn && u2.foulborn?.length ? ranged({ mod: rng.pick(u2.foulborn) }, "prefix") : null;
  if (mutated) {
    const target = u2.foulbornReplaces?.[mutated.id];
    const known = target ? mods.findIndex((m) => m.id === target) : -1;
    const at2 = known >= 0 ? known : mods.length ? rng.int(0, mods.length - 1) : 0;
    mods.splice(at2, mods.length ? 1 : 0, { ...mutated, mutated: true });
  }
  const base = baseByName.get(u2.base);
  const item = {
    id: randomUUID4(),
    name: mutated ? `Foulborn ${u2.name}` : u2.name,
    baseType: u2.base,
    class: base?.class,
    slot: "unique",
    rarity: "unique",
    category: u2.category,
    variant,
    ilvl,
    w: u2.w,
    h: u2.h,
    meta: false,
    icon: u2.icon,
    implicits,
    mods,
    ...base?.armour ? { basePercentile: rng.int(0, 100) } : {},
    quality: base?.quality ? rng.weighted([0, 10, 20], (q) => q === 20 ? 2 : 1) : void 0,
    sockets: base && !mods.some((m) => catalogMods.get(m.id)?.stats.some((st) => st.id === "local_has_no_sockets")) ? rollSockets(rng, base, ilvl) : void 0,
    req: base ? { level: Math.max(base.dropLevel, ...mods.map((m) => Math.floor(m.level * 0.8))), ...base.req } : void 0,
    ...u2.corrupted ? { corrupted: true } : {},
    ...mutated ? { foulborn: true } : {}
  };
  if (!u2.corrupted && !mutated && base && rng.next() < (G.uniqueCorruptedChance ?? 0) * (phase.craftScale ?? 1)) {
    item.corrupted = true;
    const outcomes = G.uniqueCorruptOutcomes ?? { implicit: 0.45, nothing: 0.35, sockets: 0.2 };
    const outcome = rng.weighted(Object.keys(outcomes), (k) => outcomes[k]) ?? "nothing";
    const corruption = () => {
      const e = rng.weighted((base.corrupted ? pools[base.corrupted] ?? [] : []).map((x) => ({ def: catalogMods.get(x.mod), weight: x.weight })).filter((x) => x.def), (x) => x.weight);
      return e ? rollMod(rng, e.def, "implicit") : null;
    };
    if (rng.next() < (G.doubleCorruptChance ?? 0)) {
      const a = corruption(), b = corruption();
      const two = [a, b].filter((m) => !!m && !!m.lines.length);
      if (two.length === 2 && two[0].id !== two[1].id) {
        item.implicits = two;
        item.doubleCorrupted = true;
      }
    } else if (outcome === "implicit") {
      const m = corruption();
      if (m) item.implicits = [m];
    } else if (outcome === "sockets" && item.sockets) item.sockets = rollSockets(rng, base, ilvl);
  }
  if (rng.next() < (G.foilChance ?? 0) && G.foilKinds) item.foil = rng.weighted(Object.keys(G.foilKinds), (k) => G.foilKinds[k]);
  if (!mutated && rng.next() < (G.influencedUniqueChance ?? 0)) item.influences = { [rng.weighted(Object.keys(G.influences), (k) => G.influences[k])]: true };
  rollCollectorValue(rng, item);
  if (!mutated && !u2.corrupted && !item.corrupted && !item.foil && rng.next() < (G.unidUniqueChance ?? 0)) item.identified = false;
  if (base) item.props = computeProps(item, base);
  item.stats = computeStats(item);
  return item;
}
var uniqueWeights = /* @__PURE__ */ new Map();
function generateUnique(rng, phase) {
  const L = league(), key = `${L.seed}|${phase.leagueDay}`;
  let weights = uniqueWeights.get(key);
  if (!weights) {
    weights = new Map(catalogUniques.map((x) => [x, Math.sqrt(x.weight ?? 0.01) * L.supplyFactor(x.name) * L.uniqueAvailability(x.name, x.weight, phase.leagueDay)]));
    if (uniqueWeights.size >= 4) uniqueWeights.clear();
    uniqueWeights.set(key, weights);
  }
  const u2 = rng.weighted(catalogUniques, (x) => weights.get(x));
  return u2 ? rollUnique(rng, u2, phase, !!u2.foulborn?.length && rng.next() < G.foulbornChance) : null;
}
function generateForced(rng, phase, forced) {
  return generateItem(rng, phase, forced);
}
function refresh(item) {
  const base = baseByName.get(item.baseType);
  if (base) item.props = computeProps(item, base);
  item.stats = computeStats(item);
  return item;
}
function withMod(rng, item, modId) {
  const def = catalogMods.get(modId);
  if (!def || !item.mods) return null;
  const kind = def.generation === 1 ? "prefix" : "suffix";
  const mods = item.mods.filter((m) => !catalogMods.get(m.id)?.families.some((f) => def.families.includes(f)));
  const rules = rulesOf(item);
  const cap = Math.min(item.slot === "jewel" ? 2 : Infinity, kind === "prefix" ? rules.prefixes : rules.suffixes);
  if (cap <= 0) return null;
  const side = mods.filter((m) => m.kind === kind), same = side.filter((m) => !m.fractured);
  if (side.length >= cap) {
    if (!same.length) return null;
    mods.splice(mods.indexOf(rng.pick(same)), 1);
  }
  mods.push(rollMod(rng, def, kind, void 0, effectOf(rules, kind)));
  if (def.tags.includes("influence_mod")) {
    const base = baseByName.get(item.baseType);
    const inf = Object.entries(base?.influence ?? {}).find(([, pool]) => (pools[pool] ?? []).some((x) => x.mod === modId))?.[0];
    if (inf) item.influences = { ...item.influences ?? {}, [inf]: true };
  }
  item.mods = mods;
  return refresh(item);
}
function synthesise(rng, item, n, keepInfluence = false) {
  const base = baseByName.get(item.baseType);
  if (!base?.synth || !keepInfluence && affixRules(base.implicits).locked) return null;
  const left = (pools[base.synth] ?? []).map((x) => ({ def: catalogMods.get(x.mod), weight: x.weight })).filter((x) => x.def);
  const picked = [], fams = /* @__PURE__ */ new Set();
  for (; n > 0; n--) {
    const e = rng.weighted(left.filter((x) => !x.def.families.some((f) => fams.has(f)) && !picked.some((p) => p.id === x.def.id)), (x) => x.weight);
    if (!e) break;
    e.def.families.forEach((f) => fams.add(f));
    picked.push(rollMod(rng, e.def, "implicit"));
  }
  if (!picked.length) return null;
  item.implicits = picked;
  item.synthesised = true;
  if (!keepInfluence) delete item.influences;
  delete item.eldritch;
  item.name = item.name.replace(/^Synthesised /, "");
  return refresh(item);
}
function addInfluence(rng, item) {
  const base = baseByName.get(item.baseType);
  const names = Object.keys(base?.influence ?? {}).filter((n) => !item.influences?.[n]);
  const inf = names.length ? rng.weighted(names, (n) => G.influences[n] ?? 1) : void 0;
  if (!base || !inf) return null;
  const fams = new Set((item.mods ?? []).flatMap((m) => catalogMods.get(m.id)?.families ?? []));
  const e = rng.weighted(poolOf(base.influence[inf], item.ilvl).filter((x) => !x.def.families.some((f) => fams.has(f))), (x) => x.weight);
  if (!e || !withMod(rng, item, e.def.id)) return null;
  item.influences = { ...item.influences ?? {}, [inf]: true };
  delete item.synthesised;
  delete item.fractured;
  return item;
}
function perfectRolls(item) {
  for (const m of item.mods ?? []) {
    const def = catalogMods.get(m.id);
    if (!def || m.mutated) continue;
    m.values = def.stats.map((s) => Math.max(s.min, s.max));
    m.lines = rerender(m, m.values, rulesOf(item)) ?? m.lines;
  }
  return refresh(item);
}

// src/domain/agents/tags.ts
var TEXT_TAGS = [
  [/maximum life|life regenerat|life leech|to maximum life/i, ["life", "resource"]],
  [/maximum mana|mana regenerat/i, ["mana", "resource"]],
  [/energy shield/i, ["energy_shield", "defences"]],
  [/\barmour\b/i, ["armour", "defences"]],
  [/evasion/i, ["evasion", "defences"]],
  [/resistance/i, ["resistance"]],
  [/movement speed|attack speed|cast speed/i, ["speed"]],
  [/fire/i, ["fire", "elemental"]],
  [/cold/i, ["cold", "elemental"]],
  [/lightning/i, ["lightning", "elemental"]],
  [/chaos/i, ["chaos"]],
  [/critical/i, ["critical"]],
  [/physical damage/i, ["physical_damage", "damage", "physical"]],
  [/spell|cast/i, ["caster"]],
  [/attack/i, ["attack"]],
  [/minion/i, ["minion"]],
  [/aura/i, ["aura"]],
  [/curse/i, ["curse"]],
  [/strength|dexterity|intelligence|all attributes/i, ["attribute"]],
  [/level of .*gems/i, ["gem"]],
  [/damage/i, ["damage"]]
];
var untaggedMods = /* @__PURE__ */ new Set();
var derivedTags = /* @__PURE__ */ new Map();
function modTags(m) {
  const def = catalogMods.get(m.id);
  if (def?.tags.length) return def.tags;
  if (m.veiled) return [];
  let t = derivedTags.get(m.id);
  if (!t) {
    const text = m.lines.map((l) => l.text).join("\n"), s = /* @__PURE__ */ new Set();
    for (const [re, tags] of TEXT_TAGS) if (re.test(text)) tags.forEach((x) => s.add(x));
    t = [...s];
    derivedTags.set(m.id, t);
    if (!def) untaggedMods.add(m.id);
  }
  return t;
}
var uniqueWeights2 = catalogUniques.map((u2) => u2.weight).filter((w) => w != null).sort((a, b) => a - b);
var RARE_UNIQUE_WEIGHT = uniqueWeights2[Math.floor(uniqueWeights2.length / 4)] ?? 0;
var uniqueWeight = new Map(catalogUniques.map((u2) => [u2.name, u2.weight]));
var cache = /* @__PURE__ */ new WeakMap();
function itemTags(item) {
  let t = cache.get(item);
  if (t) return t;
  const rarity = item.rarity ?? "rare", s = /* @__PURE__ */ new Set([`rarity:${rarity}`, `slot:${item.slot}`]);
  if (item.ilvl >= 82) s.add("ilvl:82+");
  if (item.influences && Object.keys(item.influences).length) s.add("influenced");
  if (item.fractured) s.add("fractured");
  if (item.corrupted) s.add("corrupted");
  if (item.foulborn) s.add("foulborn");
  if (item.synthesised) s.add("synthesised");
  if (item.eldritch) s.add("eldritch");
  if (rarity === "normal" || rarity === "magic") s.add("crafting_base");
  if (rarity === "unique") {
    const w = uniqueWeight.get(item.name);
    if (w == null || w <= RARE_UNIQUE_WEIGHT) s.add("rare_unique");
  }
  if (rarity === "rare" && hasStrongMod(item)) s.add("strong");
  const mods = (item.mods ?? []).map(modTags);
  const all = new Set(s);
  for (const m of mods) for (const x of m) all.add(x);
  t = { item: s, mods, all };
  cache.set(item, t);
  return t;
}

// src/domain/agents/feedback.ts
var clamp = (x, [lo, hi]) => Math.min(hi, Math.max(lo, x));
var slotCell = (slot) => `slot:${slot}`;
var tagCell = (slot, tag) => `${slot}|${tag}`;
function cellsOf(item) {
  if (item.rarity === "unique" || item.rarity === "gem") return [];
  const t = itemTags(item), tags = /* @__PURE__ */ new Set();
  for (const m of t.mods) for (const x of m) tags.add(x);
  return [slotCell(item.slot), ...[...tags].map((x) => tagCell(item.slot, x))];
}
var SupplyFeedback = class _SupplyFeedback {
  constructor(cfg = feedbackTable, state) {
    this.cfg = cfg;
    this.state = state ?? _SupplyFeedback.empty(0);
  }
  cfg;
  state;
  /** Bumped on every cycle so the generator can cache its weights. */
  version = 0;
  static empty(now) {
    return { demand: {}, supply: {}, weight: {}, pending: {}, lastCycle: now, cycles: 0 };
  }
  reset(now = Date.now()) {
    this.state = _SupplyFeedback.empty(now);
    this.version++;
  }
  /** A simulated buyer bought this item. */
  recordSale(item) {
    if (!this.cfg.enabled) return;
    for (const c of cellsOf(item)) this.state.pending[c] = (this.state.pending[c] ?? 0) + 1;
  }
  /** Whether a cycle is due at `now`. */
  due(now) {
    return this.cfg.enabled && now - this.state.lastCycle >= this.cfg.cycleMinutes * 6e4;
  }
  /** One cycle: `listed` are the generated Offers' items now on the market. */
  cycle(listed, now) {
    const s = this.state, { alpha } = this.cfg;
    const prevWeights = {};
    for (const c of Object.keys(s.weight)) prevWeights[c] = this.weightAt(c, now) ?? s.weight[c];
    const supplyNow = {};
    for (const it of listed) for (const c of cellsOf(it)) supplyNow[c] = (supplyNow[c] ?? 0) + 1;
    const cells = /* @__PURE__ */ new Set([...Object.keys(supplyNow), ...Object.keys(s.pending), ...Object.keys(s.demand)]);
    for (const c of cells) {
      const d = s.pending[c] ?? 0, n = supplyNow[c] ?? 0;
      s.demand[c] = s.demand[c] === void 0 ? d : alpha * d + (1 - alpha) * s.demand[c];
      s.supply[c] = n;
    }
    const groups = /* @__PURE__ */ new Map();
    for (const c of cells) {
      const g = c.startsWith("slot:") ? "slot" : c.slice(0, c.indexOf("|"));
      (groups.get(g) ?? groups.set(g, []).get(g)).push(c);
    }
    for (const group of groups.values()) {
      const md = group.reduce((a, c) => a + s.demand[c], 0) / group.length;
      const ms = group.reduce((a, c) => a + s.supply[c], 0) / group.length;
      if (md <= 0 || ms <= 0) continue;
      for (const c of group) {
        const relD = (s.demand[c] + this.cfg.minDemand) / (md + this.cfg.minDemand);
        const relS = (s.supply[c] + this.cfg.minDemand) / (ms + this.cfg.minDemand);
        const target = clamp(Math.pow(relD / relS, this.cfg.elasticity), this.cfg.weightClamp);
        const w = s.weight[c] ?? 1;
        s.weight[c] = clamp(w * clamp(target / w, [1 - this.cfg.maxStep, 1 + this.cfg.maxStep]), this.cfg.weightClamp);
      }
    }
    s.pending = {};
    s.prev = prevWeights;
    s.lastCycle = now;
    s.cycles++;
    this.version++;
    this.affixCache.clear();
  }
  slotWeight(slot) {
    return this.state.weight[slotCell(slot)] ?? 1;
  }
  affixCache = /* @__PURE__ */ new Map();
  /** Generation weight of an affix on a slot: geometric mean of its tags' cell weights (1 if none known). */
  affixWeight(slot, def) {
    const key = slot + "|" + def.id;
    let w = this.affixCache.get(key);
    if (w === void 0) {
      let log = 0, n = 0;
      for (const t of def.tags) {
        const x = this.state.weight[tagCell(slot, t)];
        if (x !== void 0) {
          log += Math.log(x);
          n++;
        }
      }
      w = n ? Math.exp(log / n) : 1;
      this.affixCache.set(key, w);
    }
    return w;
  }
  /** Scarcity factor on Fair Value: (slot weight x mean tag weight)^scarcityExponent, clamped. */
  /** A cell's weight at `now`, for Fair Value: log-linear from the weight before the last cycle to the new one over one
   *  cycle, so oversupply lowers prices gradually instead of in a step every cycleMinutes. */
  weightAt(cell, now) {
    const w = this.state.weight[cell];
    const p = this.state.prev?.[cell] ?? (w === void 0 ? void 0 : 1);
    if (w === void 0 || p === void 0 || now === void 0) return w;
    const t = Math.min(1, Math.max(0, (now - this.state.lastCycle) / (this.cfg.cycleMinutes * 6e4)));
    return Math.exp(Math.log(p) + (Math.log(w) - Math.log(p)) * t);
  }
  scarcity(item, now) {
    const cells = cellsOf(item);
    if (!cells.length) return 1;
    let log = 0, n = 0;
    for (const c of cells.slice(1)) {
      const x = this.weightAt(c, now);
      if (x !== void 0) {
        log += Math.log(x);
        n++;
      }
    }
    const w = (this.weightAt(cells[0], now) ?? 1) * (n ? Math.exp(log / n) : 1);
    return clamp(Math.pow(w, this.cfg.scarcityExponent), this.cfg.scarcityClamp);
  }
};

// src/domain/events.ts
import { readFileSync as readFileSync13 } from "node:fs";
import { join as join14 } from "node:path";
var eventTable = JSON.parse(readFileSync13(join14(DATA_DIR, "events.json"), "utf8"));
var HOUR = 36e5;
var MarketEvents = class {
  state;
  constructor(state) {
    this.state = state ?? { events: [], nextAt: 0 };
  }
  /** Active ones now (and the last few that ended, for the news list). */
  active(now) {
    return this.state.events.filter((e) => e.start <= now && e.end > now);
  }
  recent(now, hours = 48) {
    return this.state.events.filter((e) => e.end > now - hours * HOUR).sort((a, b) => b.start - a.start);
  }
  /** How far into its effect an event is: 0 before and after, 1 at the peak; rises over riseShare, then fades. */
  strength(e, now) {
    if (now <= e.start || now >= e.end) return 0;
    const t = (now - e.start) / (e.end - e.start), rise = Math.max(0.01, eventTable.riseShare);
    return t < rise ? t / rise : 1 - (t - rise) / (1 - rise);
  }
  /** A factor at an event's strength: log-linear from 1 to its peak. */
  at(peak, s) {
    return Math.exp(Math.log(peak) * s);
  }
  matches(e, item) {
    if (e.target.type === "unique") return item.rarity === "unique" && item.name.replace(/^Foulborn /, "") === e.target.name;
    if (e.target.type === "gem") return item.rarity === "gem" && item.name === e.target.name;
    return item.rarity === "rare" && itemTags(item).mods.some((m) => m.includes(e.target.name));
  }
  factor(item, now, pick) {
    if (!this.state.events.length) return 1;
    let f = 1;
    for (const e of this.state.events) {
      const s = this.strength(e, now);
      if (s > 0 && this.matches(e, item)) f *= this.at(pick(e), s);
    }
    return f;
  }
  priceFactor(item, now) {
    return this.factor(item, now, (e) => e.price);
  }
  demandFactor(item, now) {
    return this.factor(item, now, (e) => e.demand);
  }
  /** The events whose extra supply is due: each with how many listings of its target an ordinary restock adds now. */
  floods(now) {
    return this.state.events.filter((e) => e.supply > 1).map((e) => ({ e, extra: this.at(e.supply, this.strength(e, now)) - 1 })).filter((x) => x.extra > 0.01);
  }
  /** Starts a new event when one is due; returns it. `day`: the league day (prices of the targets). */
  maybeStart(rng, now, day, force) {
    if (!eventTable.enabled && !force) return null;
    this.state.events = this.state.events.filter((e2) => e2.end > now - 72 * HOUR);
    if (!force) {
      if (this.state.nextAt === 0) this.state.nextAt = now + rng.exp(eventTable.meanHoursBetween) * HOUR;
      if (now < this.state.nextAt) return null;
      this.state.nextAt = now + rng.exp(eventTable.meanHoursBetween) * HOUR;
      if (this.active(now).length >= eventTable.maxActive) return null;
    }
    const kinds = Object.entries(eventTable.kinds);
    const chosen = force ? kinds.find(([k]) => k === force) : rng.weighted(kinds, ([, k]) => k.weight);
    if (!chosen) return null;
    const [kind, def] = chosen;
    const busy = new Set(this.active(now).map((e2) => e2.target.name));
    const target = pickTarget(rng, def, day, busy);
    if (!target) return null;
    const between = (r) => r[0] + (r[1] - r[0]) * rng.next();
    const label = target.type === "tag" ? tagLabel(target.name) : target.name;
    const e = {
      id: `${now.toString(36)}-${Math.floor(rng.next() * 1e6).toString(36)}`,
      kind,
      label: def.label,
      headline: rng.pick(def.headlines).replaceAll("{name}", label),
      target,
      start: now,
      end: now + between(def.hours) * HOUR,
      price: between(def.priceFactor),
      demand: between(def.demandFactor),
      supply: def.supplyFactor
    };
    this.state.events.push(e);
    return e;
  }
};
var TAG_LABELS = { energy_shield: "Energy shield", caster: "Spell caster", attack: "Attack", critical: "Critical strike", speed: "Speed", life: "Life-stacking" };
var tagLabel = (t) => TAG_LABELS[t] ?? t.charAt(0).toUpperCase() + t.slice(1).replaceAll("_", " ");
function pickTarget(rng, def, day, busy) {
  if (def.target === "tag") {
    const tags = (def.tags ?? []).filter((t) => !busy.has(t));
    return tags.length ? { type: "tag", name: rng.pick(tags) } : null;
  }
  const lo = def.minChaos ?? 0, hi = def.maxChaos ?? Infinity;
  if (def.target === "gem") {
    const names = [...new Set((ninja?.gems ?? []).filter((g) => {
      const p = seriesAt(g.prices, day);
      return p != null && p >= lo && p <= hi;
    }).map((g) => g.name))].filter((n) => !busy.has(n));
    return names.length ? { type: "gem", name: rng.pick(names) } : null;
  }
  const known = new Set(catalogUniques.map((u2) => u2.name));
  const options = uniquesAt(day).filter((x) => x.price >= lo && x.price <= hi && known.has(x.u.name) && !busy.has(x.u.name));
  const o = rng.weighted(options, (x) => Math.pow(x.price, 0.3));
  return o ? { type: "unique", name: o.u.name, base: o.u.base } : null;
}

// src/domain/farmers.ts
import { readFileSync as readFileSync14 } from "node:fs";
import { join as join15 } from "node:path";

// src/domain/specials.ts
var specials = specialsTable;
var lerp2 = (rng, r) => r[0] + (r[1] - r[0]) * rng.next();
var skewed = (rng, r) => r[0] > 0 && r[1] > r[0] ? r[0] * Math.pow(r[1] / r[0], rng.next() ** 2) : lerp2(rng, r);
function floorDivines(item) {
  let f = item.special?.minDivines ?? 0;
  const pb = specials.premiumBases[item.baseType];
  if (pb?.minDivines && item.rarity !== "unique" && item.rarity !== "gem" && !item.corrupted && !item.mirrored) f = Math.max(f, pb.minDivines);
  for (const m of item.mods ?? []) f = Math.max(f, specials.modFloors[m.id] ?? 0);
  return f;
}
function applySpecials(rng, item) {
  if (item.rarity === "gem") return;
  const A = specials.altArt, R = specials.reflected, B = specials.bugged;
  if (A.chance > 0 && A.rarities.includes(item.rarity ?? "") && rng.next() < A.chance) {
    item.altArt = true;
    item.special = { kind: "altArt", label: A.label, factor: lerp2(rng, A.factor), minDivines: Math.round(skewed(rng, A.minDivines)) };
    return;
  }
  if (R.chance > 0 && reflectable(item) && rng.next() < R.chance) {
    reflect(rng, item);
    return;
  }
  if (B.chance > 0 && rng.next() < B.chance) bug(rng, item);
}
var reflectable = (it) => it.rarity === "rare" && (it.slot === "ring" || it.slot === "amulet") && it.identified !== false && !it.influences && !it.synthesised && !it.veiled && !it.fractured && !it.corrupted && !it.mirrored && !!it.mods?.length;
function reflect(rng, item) {
  const R = specials.reflected;
  const mods = (item.mods ?? []).filter((m) => !m.veiled);
  let signs = mods.map(() => rng.next() < R.negativeChance ? -1 : 1);
  for (let t = 0; t < 5 && mods.length > 1 && signs.every((x) => x === signs[0]) && rng.next() >= R.keepUniformChance; t++) signs = mods.map(() => rng.next() < R.negativeChance ? -1 : 1);
  const rules = rulesOf(item);
  mods.forEach((m, i) => {
    const f = lerp2(rng, R.magnitude) * signs[i];
    m.values = m.values.map((v) => Math.trunc(v * f));
    const lines = rerender(m, m.values, rules);
    if (lines) m.lines = lines;
  });
  item.mirrored = true;
  item.special = { kind: "reflected", label: R.label };
  return refresh(item);
}
var BUG_SLOTS = {
  abyssSocket: (it) => (it.slot === "ring" || it.slot === "amulet" || it.slot === "belt" && it.baseType !== "Stygian Vise") && !it.sockets?.includes("A"),
  wrongBase: (it) => !!it.mods && it.rarity !== "unique" && it.slot !== "jewel" && it.slot !== "flask",
  legacyRoll: (it) => !!it.mods?.some((m) => !m.veiled && m.values.some((v) => v > 0)),
  extraAffix: (it) => it.rarity === "rare" && !!it.mods && it.slot !== "jewel" && !!baseByName.get(it.baseType)?.pool,
  influencedSynthesised: (it) => it.rarity === "rare" && !!baseByName.get(it.baseType)?.synth && !!Object.keys(baseByName.get(it.baseType)?.influence ?? {}).length,
  fracturedInfluenced: (it) => it.rarity === "rare" && !!it.mods && it.mods.length >= 4 && !it.fractured && !!Object.keys(baseByName.get(it.baseType)?.influence ?? {}).length,
  extraSockets: (it) => {
    const b = baseByName.get(it.baseType);
    return !!b?.sockets && b.sockets < 6 && (b.sockets ?? 0) >= 1;
  }
};
function bug(rng, item, kind) {
  const B = specials.bugged;
  const k = kind ?? rng.weighted(Object.keys(B.kinds).filter((x) => BUG_SLOTS[x]?.(item)), (x) => B.kinds[x] ?? 0);
  if (!k || !BUG_SLOTS[k]?.(item)) return null;
  let ok = false;
  if (k === "abyssSocket") {
    item.sockets = [...item.sockets ?? [], "A"];
    ok = true;
  } else if (k === "wrongBase") ok = foreignMod(rng, item);
  else if (k === "legacyRoll") {
    const m = rng.pick((item.mods ?? []).filter((x) => !x.veiled && x.values.some((v) => v > 0)));
    const def = catalogMods.get(m.id);
    const f = 1 + lerp2(rng, B.overRoll);
    m.values = m.values.map((v, i) => {
      const top = Math.max(def?.stats[i]?.min ?? v, def?.stats[i]?.max ?? v);
      return v > 0 ? Math.max(v + 1, Math.round(top * f)) : v;
    });
    const lines = rerender(m, m.values, rulesOf(item));
    if (lines) {
      m.lines = lines;
      ok = true;
    }
  } else if (k === "extraAffix") ok = extraAffix(rng, item);
  else if (k === "influencedSynthesised") {
    const n = rng.int(1, 3);
    ok = !!(item.influences || addInfluence(rng, item)) && !!synthesise(rng, item, n, true);
  } else if (k === "fracturedInfluenced") {
    if (!item.influences) addInfluence(rng, item);
    const m = rng.pick((item.mods ?? []).filter((x) => !x.veiled && !x.crafted));
    if (item.influences && m) {
      m.fractured = true;
      m.lines = m.lines.map((l) => l.trade ? { ...l, trade: "fractured" + l.trade.slice(l.trade.indexOf(".")) } : l);
      item.fractured = true;
      ok = true;
    }
  } else if (k === "extraSockets") {
    const b = baseByName.get(item.baseType);
    const n = Math.min(6, (b.sockets ?? 1) + rng.int(1, 2));
    item.sockets = [Array.from({ length: n }, () => rng.pick(["R", "G", "B"])).join("")];
    ok = true;
  }
  if (!ok) return null;
  item.special = { kind: "bugged", bug: k, label: B.labels[k] ?? "Bugged", factor: lerp2(rng, B.factor), minDivines: Math.round(skewed(rng, B.minDivines)) };
  return refresh(item);
}
function overfill(rng, item, n, label = "Bugged: more affixes than it can hold") {
  let added = 0;
  for (let i = 0; i < n; i++) if (extraAffix(rng, item)) added++;
  if (!added) return null;
  const B = specials.bugged;
  item.special = { kind: "bugged", bug: "overfilled", label, factor: lerp2(rng, B.factor), minDivines: Math.round(skewed(rng, B.minDivines)) };
  return refresh(item);
}
function foreignMod(rng, item) {
  const own = baseByName.get(item.baseType);
  const ownIds = new Set((pools[own?.pool ?? ""] ?? []).map((x) => x.mod));
  const fams = new Set((item.mods ?? []).flatMap((m) => catalogMods.get(m.id)?.families ?? []));
  const others = catalogBases.filter((b) => b.pool && b.category !== own?.category && !b.category.startsWith("jewel") && b.category !== "flask" && b.dropLevel >= 50);
  for (let t = 0; t < 8; t++) {
    const b = rng.pick(others);
    const e = rng.weighted(poolOf(b.pool, item.ilvl).filter((x) => !ownIds.has(x.def.id) && !x.def.families.some((f) => fams.has(f)) && !x.def.tags.includes("influence_mod")), (x) => x.weight);
    if (e && withMod(rng, item, e.def.id)) return true;
  }
  return false;
}
function extraAffix(rng, item) {
  const base = baseByName.get(item.baseType);
  const rules = rulesOf(item), pre = rules.prefixes, suf = rules.suffixes;
  const fams = new Set((item.mods ?? []).flatMap((m) => catalogMods.get(m.id)?.families ?? []));
  const gen = rng.next() < 0.5 ? 1 : 2;
  const e = rng.weighted(poolOf(base.pool, item.ilvl).filter((x) => x.def.generation === gen && !x.def.families.some((f) => fams.has(f))), (x) => x.weight);
  if (!e) return false;
  const mods = item.mods;
  const kind = gen === 1 ? "prefix" : "suffix", cap = gen === 1 ? pre : suf;
  let fill = Math.max(1, cap - mods.filter((m) => m.kind === kind).length + 1);
  for (let x = e; x && fill > 0; fill--) {
    x.def.families.forEach((f) => fams.add(f));
    mods.push(rollMod(rng, x.def, kind, void 0, effectOf(rules, kind)));
    x = rng.weighted(poolOf(base.pool, item.ilvl).filter((y) => y.def.generation === gen && !y.def.families.some((f) => fams.has(f))), (y) => y.weight);
  }
  mods.sort((a, b) => a.kind === b.kind ? 0 : a.kind === "prefix" ? -1 : 1);
  return true;
}

// src/domain/stage-gen.ts
var stageTable = loadData("stages.json");
var STAGES = stageTable.stages;
var stageById = new Map(STAGES.map((s) => [s.id, s]));
function stageSharesAt(day) {
  const pts = stageTable.byDay;
  if (day <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    const [d1, s1] = pts[i];
    if (day <= d1) {
      const [d0, s0] = pts[i - 1];
      const f = (day - d0) / (d1 - d0);
      return s0.map((v, k) => v + (s1[k] - v) * f);
    }
  }
  return pts[pts.length - 1][1];
}
function stageAt(rng, day) {
  const shares2 = stageSharesAt(day);
  return rng.weighted(STAGES, (s) => shares2[STAGES.indexOf(s)] ?? 0) ?? STAGES[0];
}
var CATEGORY_WEIGHT2 = {
  "armour.chest": 10,
  "armour.boots": 10,
  "armour.gloves": 10,
  "armour.helmet": 10,
  "armour.shield": 6,
  "armour.quiver": 3,
  "accessory.amulet": 8,
  "accessory.ring": 12,
  "accessory.belt": 8,
  jewel: 8,
  "jewel.abyss": 3,
  flask: 4
};
var WEAPONS = [
  "weapon.wand",
  "weapon.dagger",
  "weapon.runedagger",
  "weapon.claw",
  "weapon.oneaxe",
  "weapon.onesword",
  "weapon.onemace",
  "weapon.sceptre",
  "weapon.bow",
  "weapon.staff",
  "weapon.warstaff",
  "weapon.twoaxe",
  "weapon.twosword",
  "weapon.twomace"
];
for (const w of WEAPONS) CATEGORY_WEIGHT2[w] = 1.5;
var CATEGORIES = Object.keys(CATEGORY_WEIGHT2);
var ARCH = rareMatrix.archetypes.list;
var BARE;
var rankOf = (e) => e.tierCount && e.tierCount > 1 ? ((e.tier ?? 1) - 1) / (e.tierCount - 1) : 0;
var utilityIn = (id, a) => getModProfile(id)?.vec[a] ?? 0;
var jewelUtil = /* @__PURE__ */ new Map();
var jewelUtilityOf = (def) => {
  let u2 = jewelUtil.get(def.id);
  if (u2 === void 0) {
    const text = renderMod(def, def.stats.map((st) => Math.max(st.min, st.max)))[0]?.text ?? "";
    u2 = jewelDemand(text);
    jewelUtil.set(def.id, u2);
  }
  return u2;
};
var UNIQUE_ONLY = /Timeless|Prismatic/;
var basePrice = /* @__PURE__ */ new Map();
var fitsBudget = (b, stage) => {
  if (stage.baseBudget == null) return true;
  const day = Math.round(BARE.leagueDay);
  const key = `${b.name}|${day}`;
  let p = basePrice.get(key);
  if (p === void 0) {
    p = basePriceAt(b.name, [], 82, day) ?? 0;
    basePrice.set(key, p);
  }
  return p <= stage.baseBudget * (seriesAt(ninja?.currency.divine, day) ?? 199) / 199;
};
var UTILITY_FLASK = /Quicksilver|Silver|Granite|Jade|Diamond|Basalt|Quartz|Sulphur|Amethyst|Ruby|Sapphire|Topaz|Bismuth|Aquamarine|Stibnite|Corundum|Gold Flask/;
function pickBase(rng, category, ilvl, stage) {
  const c = catalogBases.filter((b) => b.category === category && b.dropLevel <= ilvl && b.pool && !b.cluster && !UNIQUE_ONLY.test(b.name) && fitsBudget(b, stage) && (category !== "flask" || stage.id === "early" || stage.id === "earlyEnd" || UTILITY_FLASK.test(b.name)));
  if (!c.length) return void 0;
  const late = stage.id === "early" ? 0 : stage.id === "earlyEnd" ? 1 : 2;
  return rng.weighted(c, (b) => late === 0 ? 1 + b.dropLevel / 20 : Math.pow(1 + b.dropLevel, late));
}
function pickArchetype(rng, base, ilvl, slot) {
  const pool = poolOf(base.pool, ilvl);
  const opts = [];
  for (let a = 0; a < ARCH.length; a++) {
    if (!ARCH[a].slots.includes(slot)) continue;
    const fams = /* @__PURE__ */ new Set();
    for (const e of pool) if (utilityIn(e.def.id, a) >= 0.6) e.def.families.forEach((f) => fams.add(f));
    if (fams.size >= 3) opts.push({ a, w: ARCH[a].popularity * Math.min(1, fams.size / 6) });
  }
  return opts.length ? rng.weighted(opts, (o) => o.w).a : -1;
}
var utilOf = (c, def) => c.base.category.startsWith("jewel") ? jewelUtilityOf(def) : utilityIn(def.id, c.arch);
var openSide = (c, gen) => {
  const pre = c.mods.filter((m) => m.kind === "prefix").length, suf = c.mods.length - pre;
  return gen === 1 ? pre < c.cap.pre : suf < c.cap.suf;
};
function pickAffix2(c, pool, forceUseful = false) {
  const open = pool.filter((e) => openSide(c, e.def.generation) && !e.def.families.some((f) => c.fams.has(f)));
  if (!open.length) return void 0;
  const jewel = c.base.category.startsWith("jewel");
  if ((c.arch >= 0 || jewel) && (forceUseful || c.rng.next() < c.stage.coherence)) {
    const [lo, hi] = c.stage.tierWin;
    const jewelCap = c.stage.id === "early" ? 0.45 : c.stage.id === "earlyEnd" ? 0.6 : c.stage.id === "midEnd" ? 0.85 : 1;
    const useful = open.filter((e) => jewel ? utilOf(c, e.def) >= 0.3 && utilOf(c, e.def) <= jewelCap : utilOf(c, e.def) >= 0.55);
    const inWin = useful.filter((e) => {
      const r = rankOf(e);
      return r >= lo && r <= hi;
    });
    const set = inWin.length ? inWin : useful;
    if (set.length) return c.rng.weighted(set, (e) => Math.pow(utilOf(c, e.def), 2) * Math.sqrt(e.weight));
  }
  return c.rng.weighted(open, (e) => e.weight);
}
function addAffix(c, e, rules = affixRules(c.base.implicits)) {
  const kind = e.def.generation === 1 ? "prefix" : "suffix";
  const m = rollMod(c.rng, e.def, kind, e, effectOf(rules, kind));
  if (c.stage.rollLo > 0) {
    m.values = e.def.stats.map((s) => {
      const lo = Math.min(s.min, s.max), hi = Math.max(s.min, s.max);
      return Math.round(lo + (hi - lo) * (c.stage.rollLo + (1 - c.stage.rollLo) * c.rng.next()));
    });
    m.lines = rerender(m, m.values, rules) ?? m.lines;
  }
  e.def.families.forEach((f) => c.fams.add(f));
  c.mods.push(m);
  return m;
}
function bareItem(rng, base, ilvl, rarity) {
  const it = generateForced(rng, BARE, { category: base.category, ilvl, normal: rarity === "normal", magic: rarity === "magic", base: base.name });
  for (const k of ["influences", "fractured", "corrupted", "doubleCorrupted", "eldritch", "synthesised", "veiled", "enchants", "mirrored", "split", "identified"]) delete it[k];
  it.mods = [];
  it.implicits = base.implicits.map((id) => catalogMods.get(id)).filter((d) => !!d).map((d) => rollMod(rng, d, "implicit"));
  return it;
}
function makeRare(rng, stage, category) {
  const ilvl = rng.int(stage.ilvl[0], stage.ilvl[1]);
  const breach = category === "armour.chest" && !!GRASPING && GRASPING.dropLevel <= ilvl && rng.next() < (stage.sources?.breach ?? 0);
  const base = breach ? GRASPING : pickBase(rng, category, ilvl, stage);
  if (!base) return void 0;
  const slot = slotOf(category);
  const jewel = category.startsWith("jewel");
  const side = jewel || category === "accessory.trinket" ? 2 : 3;
  const rules = affixRules(base.implicits);
  const item = bareItem(rng, base, ilvl, "rare");
  const c = { rng, stage, base, ilvl, arch: pickArchetype(rng, base, ilvl, slot), mods: [], fams: /* @__PURE__ */ new Set(), cap: { pre: Math.min(side, rules.prefixes), suf: Math.min(side, rules.suffixes) } };
  let pool = poolOf(base.pool, ilvl);
  const infNames = Object.keys(base.influence ?? {});
  if (!jewel && infNames.length && rng.next() < stage.influence) {
    const names = [rng.pick(infNames)];
    if (rng.next() < stage.doubleInf) {
      const o = infNames.filter((n) => n !== names[0]);
      if (o.length) names.push(rng.pick(o));
    }
    item.influences = {};
    for (const n of names) {
      const ip = poolOf(base.influence[n], ilvl);
      const e = pickAffix2(c, ip, true);
      if (e) {
        addAffix(c, e, rules);
        item.influences[n] = true;
      }
      pool = pool.concat(ip);
    }
    if (!Object.keys(item.influences).length) delete item.influences;
  }
  let roll = jewel || breach ? 1 : rng.next();
  const kind = breach ? "breach" : SOURCE_KINDS.find((k) => (roll -= stage.sources?.[k] ?? 0) < 0);
  if (kind) {
    const defs = modSources.filter((s) => s.kind === kind && (!s.bases || s.bases.includes(base.name))).flatMap((s) => s.mods[category] ?? []).map((id) => catalogMods.get(id)).filter((d) => !!d && d.level <= ilvl);
    const def = defs.length ? rng.pick(defs) : void 0;
    if (def && openSide(c, def.generation) && !def.families.some((f) => c.fams.has(f))) addAffix(c, { def, weight: 1 }, rules);
  }
  const target = Math.min(c.cap.pre + c.cap.suf, rng.int(...jewel ? stage.jewelMods : stage.rareMods));
  const crafted = !jewel && rng.next() < stage.crafted;
  const natural = crafted ? target - 1 : target;
  while (c.mods.length < natural) {
    const e = pickAffix2(c, pool);
    if (!e) break;
    addAffix(c, e, rules);
  }
  if (crafted && base.crafted) {
    const cp = poolOf(base.crafted, ilvl);
    const meta = rng.next() < stage.meta ? cp.filter((e2) => /CannotChange(Prefixes|Suffixes)/.test(e2.def.id)) : [];
    const e = meta.length ? rng.pick(meta.filter((x) => openSide(c, x.def.generation)).concat(meta).slice(0, 1)) : pickAffix2(c, cp, true);
    if (e && openSide(c, e.def.generation) && !e.def.families.some((f) => c.fams.has(f))) {
      const m = addAffix(c, e, rules);
      c.mods[c.mods.length - 1] = { ...asSection(m, "crafted"), crafted: true };
    }
  }
  if (!item.influences && !jewel && c.mods.length >= 4 && rng.next() < stage.fractured) {
    const cand = c.mods.map((m, i) => ({ m, i })).filter((x) => !x.m.crafted && utilityIn(x.m.id, c.arch) >= 0.6);
    if (cand.length) {
      const { m, i } = rng.pick(cand);
      c.mods[i] = { ...asSection(m, "fractured"), fractured: true };
      item.fractured = true;
    }
  }
  item.mods = c.mods.sort((a, b) => a.kind === b.kind ? 0 : a.kind === "prefix" ? -1 : 1);
  if (!item.influences && !rules.locked && base.eldritch && rng.next() < stage.eldritch) {
    const of = (gen) => {
      const xs = (pools[base.eldritch] ?? []).map((x) => ({ def: catalogMods.get(x.mod), weight: x.weight })).filter((x) => x.def && x.def.generation === gen && x.def.level <= ilvl);
      const best = stage.id === "endgame" ? xs.filter((x) => x.def.tier <= 2) : stage.id === "lateEnd" ? xs.filter((x) => x.def.tier <= 4) : xs;
      return rng.weighted(best.length ? best : xs, (x) => x.weight);
    };
    const picks = [of(28), of(29)].filter((x) => !!x);
    if (picks.length) {
      item.implicits = picks.map((x) => rollMod(rng, x.def, "implicit"));
      item.eldritch = true;
    }
  }
  if (!item.influences && !item.eldritch && !item.fractured && rng.next() < stage.synth) synthesise(rng, item, rng.int(1, 3));
  if (category === "accessory.amulet" && rng.next() < (stage.anoint ?? 0)) anoint(rng, item);
  else if (category === "accessory.ring" && rng.next() < (stage.anoint ?? 0) * (stageTable.ringAnoint ?? 0)) anointRing(rng, item);
  if (base.alwaysCorrupted) item.corrupted = true;
  else if (rng.next() < (generation.mirroredRareChance ?? 0)) item.mirrored = true;
  else if (stage.id !== "early" && rng.next() < (generation.splitRareChance ?? 0)) item.split = true;
  return refresh(item);
}
var GRANTED = catalogMods.get("GrantedPassive");
var GRASPING = baseByName.get("Grasping Mail");
var SOURCE_KINDS = ["corruptedEssence", "essence", "fossil", "temple"];
function anoint(rng, item) {
  if (!GRANTED || item.enchants?.some((e) => e.id.startsWith("GrantedPassive"))) return;
  const a = rng.weighted(anoints, (x) => Math.sqrt(Math.max(1, anointCostChaos(x.hash, BARE.leagueDay))));
  if (!a) return;
  const m = rollMod(rng, GRANTED, "implicit");
  item.enchants = [...item.enchants ?? [], { ...m, values: [a.hash], lines: sectionLines(renderMod(GRANTED, [a.hash]), "implicit") }];
}
function anointRing(rng, item) {
  if (item.enchants?.length) return;
  const a = rng.weighted(ringAnoints, (x) => 1 / Math.sqrt(Math.max(1, oilsCostChaos(x.oils, BARE.leagueDay))));
  const def = a && catalogMods.get(a.mod);
  if (!def) return;
  item.enchants = [rollMod(rng, def, "implicit")];
}
function makeMagic(rng, stage) {
  const donor = stage.id === "midEnd" || stage.id === "lateEnd" || stage.id === "endgame";
  const category = rng.next() < (donor ? 0.4 : 0.6) ? rng.next() < 0.2 ? "tincture" : "flask" : donor ? rng.pick(["accessory.amulet", "accessory.ring", "jewel", "jewel", "jewel.abyss", "weapon.bow", "weapon.wand", "armour.quiver"]) : rng.pick(CATEGORIES.filter((c2) => c2 !== "flask"));
  const ilvl = category === "flask" && stage.id === "endgame" ? rng.int(84, 86) : rng.int(stage.ilvl[0], stage.ilvl[1]);
  const base = pickBase(rng, category, ilvl, stage);
  if (!base) return void 0;
  const item = bareItem(rng, base, ilvl, "magic");
  const rules = affixRules(base.implicits);
  const c = { rng, stage, base, ilvl, arch: pickArchetype(rng, base, ilvl, slotOf(category)), mods: [], fams: /* @__PURE__ */ new Set(), cap: { pre: 1, suf: 1 } };
  const pool = poolOf(base.pool, ilvl);
  const top = stage.id === "lateEnd" || stage.id === "endgame";
  if (category === "flask" && (donor || top)) {
    const [lo, hi] = stage.tierWin;
    const win = (xs) => {
      const w = xs.filter((e) => {
        const r = rankOf(e);
        return r >= lo && r <= hi;
      });
      return w.length ? w : xs;
    };
    const pre2 = win(pool.filter((e) => /^Flask(EffectReducedDuration|ChargesUsed|IncreasedDuration|ExtraCharges)/.test(e.def.id)));
    const suf2 = win(pool.filter((e) => /^FlaskBuff(Armour|Evasion|CriticalChance|CurseEffect|Resistances|MovementSpeed|AvoidStun)/.test(e.def.id)));
    const p = rng.weighted(pre2, (e) => (/EffectReducedDuration/.test(e.def.id) ? top ? 6 : 2 : 1) * e.weight), sx = rng.weighted(suf2, (e) => e.weight);
    if (p) addAffix(c, p, rules);
    if (sx) addAffix(c, sx, rules);
  } else {
    const n = top ? 2 : rng.int(1, 2);
    while (c.mods.length < n) {
      const e = pickAffix2(c, pool, top || c.mods.length === 0);
      if (!e) break;
      addAffix(c, e, rules);
    }
  }
  item.mods = c.mods.sort((a, b) => a.kind === b.kind ? 0 : a.kind === "prefix" ? -1 : 1);
  const pre = item.mods.find((m) => m.kind === "prefix")?.name, suf = item.mods.find((m) => m.kind === "suffix")?.name;
  item.name = [pre, base.name, suf].filter(Boolean).join(" ");
  return refresh(item);
}
function makeCraftBase(rng, stage) {
  const category = rng.pick(CATEGORIES.filter((c) => c !== "flask" && c !== "accessory.trinket" && !c.startsWith("jewel")));
  const ilvl = Math.max(stage.ilvl[0], rng.int(Math.max(stage.ilvl[0], 82), Math.max(stage.ilvl[1], 84)));
  const nTop = stage.id === "endgame" ? 2 : stage.id === "lateEnd" ? 3 : 4;
  const top = catalogBases.filter((b) => b.category === category && b.dropLevel <= ilvl && b.pool && !UNIQUE_ONLY.test(b.name) && fitsBudget(b, stage)).sort((a, b) => b.dropLevel - a.dropLevel).slice(0, nTop);
  if (!top.length) return void 0;
  const base = rng.pick(top);
  const item = bareItem(rng, base, stage.id === "endgame" ? 86 : Math.min(86, ilvl), "normal");
  const infNames = Object.keys(base.influence ?? {});
  const infChance = stage.id === "endgame" ? 0.7 : stage.id === "lateEnd" ? 0.4 : stage.influence;
  if (infNames.length && rng.next() < infChance) item.influences = { [rng.pick(infNames)]: true };
  return refresh(item);
}
function makeFracturedBase(rng, stage) {
  const category = rng.pick(["armour.boots", "armour.gloves", "armour.helmet", "armour.chest", "accessory.ring", "accessory.amulet", "accessory.belt", "weapon.bow", "weapon.wand", "armour.quiver"]);
  const ilvl = rng.int(Math.max(stage.ilvl[0], 75), Math.max(stage.ilvl[1], 84));
  const base = pickBase(rng, category, ilvl, stage);
  if (!base) return void 0;
  const rules = affixRules(base.implicits);
  const item = bareItem(rng, base, ilvl, "rare");
  const c = { rng, stage, base, ilvl, arch: pickArchetype(rng, base, ilvl, slotOf(category)), mods: [], fams: /* @__PURE__ */ new Set(), cap: { pre: Math.min(3, rules.prefixes), suf: Math.min(3, rules.suffixes) } };
  const pool = poolOf(base.pool, ilvl);
  const first = pickAffix2(c, pool, true);
  if (!first) return void 0;
  const fm = addAffix(c, first, rules);
  c.mods[0] = { ...asSection(fm, "fractured"), fractured: true };
  const n = rng.int(4, 5);
  const keep = c.stage;
  c.stage = { ...keep, coherence: 0.15 };
  while (c.mods.length < n) {
    const e = pickAffix2(c, pool);
    if (!e) break;
    addAffix(c, e, rules);
  }
  c.stage = keep;
  item.mods = c.mods.sort((a, b) => a.kind === b.kind ? 0 : a.kind === "prefix" ? -1 : 1);
  item.fractured = true;
  return refresh(item);
}
function makeCluster(rng, stage) {
  let best, bestScore = -1;
  for (let k = 0; k < stage.clusterK; k++) {
    const ilvl = rng.int(Math.max(stage.ilvl[0], 50), stage.ilvl[1]);
    const base = rng.pick(catalogBases.filter((b) => b.category === "jewel.cluster"));
    const it = generateForced(rng, BARE, { category: "jewel.cluster", ilvl, normal: false, magic: false, base: base.name });
    for (const k2 of ["corrupted", "mirrored", "split", "identified"]) delete it[k2];
    const score = (it.mods ?? []).filter((m) => m.id.startsWith("AfflictionNotable")).length * 10 + (it.mods?.length ?? 0) + it.ilvl / 100;
    if (score > bestScore) {
      best = it;
      bestScore = score;
    }
  }
  return best;
}
var KINDS = ["rare", "magic", "craftBase", "fracturedBase", "cluster"];
function generateStageItem(rng, stage, phase) {
  BARE = { ...phase, craftScale: 0, qualityBias: 0 };
  for (let guard = 0; guard < 20; guard++) {
    const kind = rng.weighted(KINDS, (k) => stage.mix[k] ?? 0);
    const category = rng.weighted(CATEGORIES.filter((c) => c !== "flask"), (c) => CATEGORY_WEIGHT2[c]);
    let item;
    try {
      item = kind === "rare" ? makeRare(rng, stage, category) : kind === "magic" ? makeMagic(rng, stage) : kind === "craftBase" ? makeCraftBase(rng, stage) : kind === "fracturedBase" ? makeFracturedBase(rng, stage) : makeCluster(rng, stage);
    } catch {
      item = void 0;
    }
    if (item && (item.rarity !== "rare" || (item.mods?.length ?? 0) > 0 || kind === "cluster")) return { kind, item };
  }
  return void 0;
}
function generateStageRare(rng, stageId, phase, category) {
  const stage = stageById.get(stageId);
  if (!stage) return void 0;
  BARE = { ...phase, craftScale: 0, qualityBias: 0 };
  try {
    return makeRare(rng, stage, category);
  } catch {
    return void 0;
  }
}

// src/domain/farmers.ts
var farmerTable = JSON.parse(readFileSync14(join15(DATA_DIR, "farmers.json"), "utf8"));
{
  const share = envInt("LE_FARMER_PERCENT", 0, 100), crafters = envInt("LE_CRAFTER_PERCENT", 0, 1e3);
  if (share !== void 0) farmerTable.share = share / 100;
  if (crafters !== void 0) {
    for (const f of farmerTable.farmers) if (f.items.every((s) => s.kind === "crafted")) f.weight *= crafters / 100;
  }
}
function farmItem(rng, phase, effort = 1) {
  const tries = (n) => Math.max(1, Math.round(n * effort));
  const day = phase.leagueDay;
  const f = rng.weighted(farmerTable.farmers, (x) => x.fromDay !== void 0 && day < x.fromDay ? 0 : x.weight);
  const src = f && rng.weighted(f.items, (x) => x.weight);
  if (!f || !src) return null;
  let markup = 1, minDivines = 0;
  let item = null;
  const bulk = "bulk" in src && src.bulk ? rng.int(src.bulk[0], src.bulk[1]) - 1 : 0;
  if (src.kind === "unique") {
    const one = () => {
      const it = unique(rng, phase, src.names, src.pick);
      if (it && src.unid) {
        it.identified = false;
        it.gamble = true;
      }
      return it;
    };
    item = one();
    const copies = item ? Math.min(bulk, Math.floor(100 / Math.max(1, fairValueChaos(item, phase)))) : 0;
    if (item && copies > 0) {
      const name = item.name.replace(/^Foulborn /, "");
      const extra = Array.from({ length: copies }, () => {
        const it = unique(rng, phase, [name]);
        if (it && src.unid) {
          it.identified = false;
          it.gamble = true;
        }
        return it;
      }).filter((x) => !!x);
      return { item, farmer: f.id, label: f.label, markup, extra };
    }
  } else if (src.kind === "base") {
    const base = baseByName.get(rng.weighted(src.names, (n) => listWeight(n)) ?? rng.pick(src.names));
    if (base) item = generateForced(rng, phase, { category: base.category, base: base.name, ilvl: rng.int(83, 86), normal: src.rarity !== "rare", magic: false });
  } else if (src.kind === "rare") item = bestOf(rng, phase, tries(src.tries ?? 1), () => {
    const it = generateForced(rng, phase, { category: src.category, ilvl: src.ilvl ? rng.int(src.ilvl[0], src.ilvl[1]) : rng.int(Math.max(phase.minIlvl, 75), 86), normal: false, magic: false });
    for (const m of src.mods ?? []) withMod(rng, it, m);
    return it;
  }, src.influence ? 1 : 0, 0, src.perfect);
  if (src.kind === "rare" && item) {
    if (src.overfill && rng.next() < src.overfill.chance) overfill(rng, item, rng.int(src.overfill.n[0], src.overfill.n[1]), src.overfill.label);
    if (src.unid) item.identified = false;
    if (bulk > 0) {
      const extra = [];
      for (let i = 0; i < bulk; i++) {
        const it = generateForced(rng, phase, { category: src.category, base: item.baseType, ilvl: item.ilvl, normal: false, magic: false });
        if (src.unid) it.identified = false;
        extra.push(it);
      }
      return { item, farmer: f.id, label: f.label, markup, extra };
    }
  }
  if (src.kind === "crafted") {
    const c = farmerTable.crafting[src.skill];
    if (!c) return null;
    const first = generateItem(rng, phase);
    const category = first.category ?? "";
    if (!category || first.rarity === "unique" || category === "flask" || category === "jewel.cluster") return null;
    const make = c.stage ? () => generateStageRare(rng, c.stage, phase, category) ?? generateForced(rng, phase, { category, ilvl: 84, normal: false, magic: false }) : () => generateForced(rng, phase, {
      category,
      ilvl: c.ilvl ? rng.int(c.ilvl[0], c.ilvl[1]) : rng.int(Math.max(phase.minIlvl, 75), 86),
      normal: false,
      magic: false
    });
    item = bestOf(
      rng,
      phase,
      c.stage ? Math.max(1, Math.round((c.stageTries ?? 2) * Math.max(effort, 0.5))) : tries(c.tries),
      make,
      c.influenceChance ?? 0,
      c.fracturedChance ?? 0,
      c.perfect
    );
    if (item) finish(rng, item, c);
    markup = c.markup[0] + (c.markup[1] - c.markup[0]) * rng.next();
    let towardTop = 0;
    if (c.minDivines && c.minDivines[1] > 0) minDivines = Math.round(c.minDivines[0] + (c.minDivines[1] - c.minDivines[0]) * rng.next());
    if (minDivines && c.upToMirrors) towardTop = Math.pow(rng.next(), c.priceSkew ?? 1);
    return item ? { item, farmer: f.id, label: f.label, markup, ...minDivines ? { minDivines } : {}, ...c.upToMirrors ? { upToMirrors: c.upToMirrors, towardTop } : {} } : null;
  }
  return item ? { item, farmer: f.id, label: f.label, markup, ...minDivines ? { minDivines } : {} } : null;
}
function finish(rng, item, c) {
  if (c.synthesisedChance && rng.next() < c.synthesisedChance) {
    const [lo, hi] = c.synthImplicits ?? [1, 3];
    if (synthesise(rng, item, rng.int(lo, hi))) {
      if (c.perfect) perfectRolls(item);
      return;
    }
  }
  if (!item.influences && c.influenceChance && rng.next() < c.influenceChance * 0.5) addInfluence(rng, item);
  if (item.influences && Object.keys(item.influences).length === 1 && c.doubleInfluenceChance && rng.next() < c.doubleInfluenceChance) addInfluence(rng, item);
  if (c.perfect) perfectRolls(item);
  if (c.elevate) {
    if (!item.influences) addInfluence(rng, item);
    const counts = Object.keys(c.elevate);
    const n = Number(rng.weighted(counts, (k) => c.elevate[k]) ?? 1);
    if (item.influences && elevate(rng, item, n) < n) addInfluence(rng, item) && elevate(rng, item, n);
  }
  rollCollectorValue(rng, item);
}
function bestOf(rng, phase, tries, make, influenceChance, fracturedChance, perfect) {
  const wantInfluence = rng.next() < influenceChance, wantFractured = rng.next() < fracturedChance;
  let best = null, bestValue = -1, bestPreferred = false;
  for (let i = 0; i < Math.max(1, tries); i++) {
    const it = make();
    if (it.rarity !== "rare" || it.identified === false) continue;
    const preferred = (!wantInfluence || !!it.influences) && (!wantFractured || !!it.fractured);
    const v = fairValueChaos(it, phase);
    if (preferred && !bestPreferred || preferred === bestPreferred && v > bestValue) {
      best = it;
      bestValue = v;
      bestPreferred = preferred;
    }
  }
  return best && perfect ? perfectRolls(best) : best;
}
function unique(rng, phase, names, pick) {
  const L = league();
  const seen = names.filter((n) => catalogUniques.some((u2) => u2.name === n && L.uniqueAvailability(u2.name, u2.weight, phase.leagueDay) > 0.3));
  if (!seen.length) return null;
  names = seen;
  let name;
  if (pick === "dear") {
    const price = new Map(uniquesAt(phase.leagueDay).map((x) => [x.u.name, x.price]));
    name = rng.weighted(names, (n) => Math.sqrt(price.get(n) ?? 1)) ?? rng.pick(names);
  } else name = rng.pick(names);
  const options = catalogUniques.filter((u2) => u2.name === name);
  return options.length ? rollUnique(rng, rng.pick(options), phase) : null;
}

// src/domain/listing-gen.ts
function fairValueIn(ctx, item, base = fairValueChaos(item, ctx.phase)) {
  const v = base * ctx.feedback.scarcity(item, ctx.now) * ctx.events.priceFactor(item, ctx.now);
  const floor = Math.max(floorDivines(item), reasonFloorDivines(item));
  return floor > 0 ? Math.max(v, floor * ctx.divChaos) : v;
}
function makeListing(rng, ctx, initial = false, forced) {
  const phase = ctx.phase;
  const farmed = forced || rng.next() >= farmerTable.share ? null : farmItem(rng, phase, initial ? 0.33 : 1);
  const unique2 = forced ?? farmed?.item ?? (rng.next() < phase.uniqueShare ? generateUnique(rng, phase) : null);
  const gem = unique2 ? null : rng.next() < (generation.gemShare ?? 0) ? generateGem(rng, phase) : rng.next() < (generation.mapShare ?? 0) ? generateMap(rng, phase) : rng.next() < (generation.miscShare ?? 0) ? generateMisc(rng, phase) : null;
  const staged = unique2 || gem || rng.next() < stageTable.floorShare ? void 0 : generateStageItem(rng, stageAt(rng, phase.leagueDay), phase)?.item;
  let item = unique2 ?? gem ?? staged ?? generateItem(rng, phase);
  for (let t = 0; t < 6 && !unique2 && !gem && !staged && !wouldList(rng, item, fairValueChaos(item, phase)); t++) item = generateItem(rng, phase);
  if (!unique2 && !gem && needsMovementSpeed(item) && rng.next() < (curation.bootsAddMs ?? 0)) addMovementSpeed(rng, item);
  if (!forced) applySpecials(rng, item);
  let base = fairValueChaos(item, phase);
  let fair = fairValueIn(ctx, item, base);
  if (!forced && readyForSale(rng, item, fair / ctx.divChaos)) {
    base = fairValueChaos(item, phase);
    fair = fairValueIn(ctx, item, base);
  }
  const terms = farmed ? (({ item: _i, extra: _e, ...t }) => t)(farmed) : null;
  const valued = (x) => {
    const b = fairValueChaos(x, phase);
    return { item: x, fair: fairValueIn(ctx, x, b), base: b };
  };
  return { item, fair, base, farmed: terms, ...farmed?.extra?.length ? { extra: farmed.extra.map(valued) } : {} };
}
function readyForSale(rng, item, fairDivines) {
  const base = baseByName.get(item.baseType);
  const max = base?.sockets ? Math.min(base.sockets, base.w * base.h, 6) : 0;
  return prepareForSale(rng, item, fairDivines, max, base?.req ?? { str: 0, dex: 0, int: 0 });
}
function makeChunk(c, ctx) {
  const rng = new Rng(c.seed);
  return Array.from({ length: c.count }, () => makeListing(rng, ctx, true));
}

// src/domain/listing-worker.ts
function run(d) {
  setLeague(new League(d.leagueSeed));
  setPriceAdjust(d.priceAdjust);
  const feedback = new SupplyFeedback(void 0, d.feedback);
  setGenerationBias(feedback);
  const ctx = { phase: d.phase, now: d.now, divChaos: d.divChaos, feedback, events: new MarketEvents(d.events) };
  const sig = new Int32Array(d.shared);
  for (let k = Atomics.add(sig, 1, 1); k < d.chunks.length; k = Atomics.add(sig, 1, 1)) {
    try {
      d.port.postMessage({ k, made: makeChunk(d.chunks[k], ctx) });
    } catch (e) {
      d.port.postMessage({ k, error: String(e?.stack ?? e) });
    }
    Atomics.add(sig, 0, 1);
    Atomics.notify(sig, 0);
  }
  d.port.close();
}
export {
  run
};
//# sourceMappingURL=le-trade-worker.mjs.map
