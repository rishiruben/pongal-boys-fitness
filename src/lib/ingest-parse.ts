/**
 * Parse health-data pushes from phone bridge apps into normalized records.
 * One sync URL accepts every format below; the parser detects which one it got.
 *
 *  - "hcwebhook": HC Webhook (Android, Health Connect) and Health Webhook (iOS, same schema
 *     plus "platform":"ios"). https://github.com/mcnaveen/health-connect-webhook/blob/main/docs/webhook.md
 *  - "hae": Health Auto Export REST automation (iOS). { data: { metrics: [...], workouts: [...] } }
 *  - "marrow": Marrow (iOS, free automations). Same { data: { metrics, workouts } } envelope as HAE, but
 *     metric dates are plain days and workouts are flat: { activity, start, end, duration_min, kcal,
 *     distance_mi, avg_hr, source }. Also its "Rows" shape: { source: "marrow", kind, rows: [...] }.
 *     https://marrowhealthapp.com/automations
 *  - "simple": our own minimal JSON for an iOS Shortcut / anything else:
 *       { "steps": 8421 }                       today's total (server picks today's date)
 *       { "steps": 8421, "date": "2026-12-12" }
 *       { "days": [{ "date": "2026-12-11", "steps": 9000 }, ...] }
 *       { "workouts": [{ "type": "run", "start": "...", "duration_min": 30, "distance_km": 5 }] }
 *
 * Pure function: no database access, so it is unit-tested directly.
 */
import { normalizeActivityType } from "./activities";
import { localDate, localDateOfTimestamp, parseTimestamp } from "./time";

export type IngestSource = "apple" | "android";

export interface NormActivity {
  source: IngestSource;
  externalId: string;
  type: string;
  rawType: string | null;
  title: string | null;
  startTime: Date;
  durationSec: number;
  distanceM: number | null;
  calories: number | null;
  avgHr: number | null;
  localDate: string;
}

export interface NormSteps {
  sourceKey: string;
  recordKey: string;
  localDate: string;
  count: number;
}

export interface ParseResult {
  format: "hcwebhook" | "hae" | "marrow" | "simple" | "unknown";
  source: IngestSource;
  /** Timezone the phone reported, if any (used to keep the athlete's timezone current). */
  timezone: string | null;
  activities: NormActivity[];
  steps: NormSteps[];
  /** External ids the source says were deleted. */
  deletedIds: string[];
  warnings: string[];
}

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** Numbers may arrive as strings from Shortcuts ("8,421", "8421.0"). */
export function num(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string") {
    // "8,421", "8421 steps", "8421 count"; several lines (a Shortcuts list) are added up.
    const parts = v.split(/[\n;]+/).map((p) => p.trim()).filter(Boolean);
    if (!parts.length) return null;
    let total = 0;
    for (const p of parts) {
      const m = p.match(/^(-?[\d,]*\.?\d+)\s*[a-z]*$/i);
      if (!m) return null;
      const n = Number(m[1].replace(/,/g, ""));
      if (!Number.isFinite(n)) return null;
      total += n;
    }
    return total;
  }
  if (isObj(v) && "qty" in v) return num(v.qty);
  return null;
}

const DIST_UNITS: Record<string, number> = { m: 1, km: 1000, mi: 1609.344, yd: 0.9144, ft: 0.3048 };

function qtyToMeters(v: unknown): number | null {
  if (isObj(v)) {
    const q = num(v.qty);
    const unit = String(v.units ?? "km").toLowerCase();
    if (q === null) return null;
    return q * (DIST_UNITS[unit] ?? 1000);
  }
  return null;
}

function qtyToKcal(v: unknown): number | null {
  if (!isObj(v)) return num(v);
  const q = num(v.qty);
  if (q === null) return null;
  return String(v.units ?? "kcal").toLowerCase() === "kj" ? q / 4.184 : q;
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Marrow's nested JSON reuses HAE's envelope; tell them apart by Marrow's flat workout fields and plain-day dates. */
function looksLikeMarrow(data: Json): boolean {
  if (arr(data.workouts).some((w) => isObj(w) && ("activity" in w || "duration_min" in w || "distance_mi" in w || "distance_km" in w))) return true;
  return arr(data.metrics).some((m) => isObj(m) && arr(m.data).some((d) => isObj(d) && typeof d.date === "string" && DAY_RE.test(d.date)));
}

export function detectFormat(body: unknown): ParseResult["format"] {
  if (!isObj(body)) return "unknown";
  if (String(body.source ?? "").toLowerCase() === "marrow" && Array.isArray(body.rows)) return "marrow";
  if (isObj(body.data) && (Array.isArray(body.data.metrics) || Array.isArray(body.data.workouts))) return looksLikeMarrow(body.data) ? "marrow" : "hae";
  const primitiveSteps = Array.isArray(body.steps) && body.steps.every((x) => typeof x === "number" || typeof x === "string");
  if (primitiveSteps) return "simple";
  if (Array.isArray(body.steps) || Array.isArray(body.exercise) || Array.isArray(body.exercise_sessions) || "app_version" in body) return "hcwebhook";
  if ("steps" in body || Array.isArray(body.days) || Array.isArray(body.workouts)) return "simple";
  return "unknown";
}

export function parsePayload(body: unknown, userTimeZone: string, now = new Date()): ParseResult {
  const format = detectFormat(body);
  const result: ParseResult = { format, source: "apple", timezone: null, activities: [], steps: [], deletedIds: [], warnings: [] };
  if (!isObj(body)) {
    result.warnings.push("Body was not a JSON object.");
    return result;
  }
  if (format === "hcwebhook") parseHcWebhook(body, userTimeZone, result);
  else if (format === "hae") parseHae(body, userTimeZone, result);
  else if (format === "marrow") parseMarrow(body, userTimeZone, now, result);
  else if (format === "simple") parseSimple(body, userTimeZone, now, result);
  else result.warnings.push("Unrecognised payload: expected steps/exercise (HC Webhook), data.metrics (Health Auto Export or Marrow) or {\"steps\": N}.");
  return result;
}

// ---------- HC Webhook (Android) / Health Webhook (iOS) ----------

function parseHcWebhook(body: Json, userTz: string, out: ParseResult) {
  const platform = String(body.platform ?? "android").toLowerCase();
  out.source = platform === "ios" ? "apple" : "android";
  const tz = typeof body.timezone === "string" ? body.timezone : null;
  out.timezone = tz;
  const zone = tz ?? userTz;

  for (const raw of arr(body.steps)) {
    if (!isObj(raw)) continue;
    const count = num(raw.count);
    const start = typeof raw.start_time === "string" ? raw.start_time : typeof raw.time === "string" ? raw.time : null;
    if (count === null || !start) continue;
    const date = localDateOfTimestamp(start, zone);
    if (!date) continue;
    const meta = isObj(raw.metadata) ? raw.metadata : null;
    // HC Webhook adds a day up itself, or with another setting sends slices of up to 15 minutes. Only slices may be summed.
    const from = parseTimestamp(start);
    const to = parseTimestamp(raw.end_time);
    const slice = platform !== "ios" && from !== null && to !== null && to.getTime() - from.getTime() <= 15 * 60_000;
    const origin = meta && typeof meta.data_origin === "string" ? meta.data_origin : slice ? "slices" : "combined";
    const id = meta && typeof meta.id === "string" && meta.id ? meta.id : `t:${start}`;
    out.steps.push({ sourceKey: `${out.source}:${origin}`, recordKey: id, localDate: date, count: Math.round(count) });
  }

  const sessions = [...arr(body.exercise), ...arr(body.exercise_sessions)];
  for (const raw of sessions) {
    if (!isObj(raw)) continue;
    const startRaw = raw.start_time ?? raw.start;
    const start = parseTimestamp(startRaw);
    if (!start) continue;
    const end = parseTimestamp(raw.end_time ?? raw.end);
    let durationSec = num(raw.duration_seconds) ?? (end ? (end.getTime() - start.getTime()) / 1000 : 0);
    durationSec = Math.max(0, Math.round(durationSec));
    const rawType = raw.type ?? raw.exercise_type ?? raw.title;
    const meta = isObj(raw.metadata) ? raw.metadata : null;
    const id = meta && typeof meta.id === "string" && meta.id ? meta.id : `t:${String(startRaw)}|${String(rawType)}`;
    out.activities.push({
      source: out.source,
      externalId: id,
      type: normalizeActivityType(rawType),
      rawType: rawType === undefined ? null : String(rawType),
      title: typeof raw.title === "string" ? raw.title : null,
      startTime: start,
      durationSec,
      distanceM: num(raw.distance_meters),
      calories: num(raw.active_calories ?? raw.calories),
      avgHr: num(raw.avg_heart_rate_bpm),
      localDate: localDateOfTimestamp(String(startRaw), zone) ?? localDate(start, zone),
    });
  }

  for (const raw of arr(body.deleted)) {
    if (typeof raw === "string") out.deletedIds.push(raw);
    else if (isObj(raw)) {
      const id = raw.id ?? (isObj(raw.metadata) ? raw.metadata.id : undefined) ?? raw.record_id;
      if (typeof id === "string" && id) out.deletedIds.push(id);
    }
  }
}

// ---------- Health Auto Export (iOS) ----------

function parseHae(body: Json, userTz: string, out: ParseResult) {
  out.source = "apple";
  const data = body.data as Json;
  for (const metric of arr(data.metrics)) {
    if (!isObj(metric)) continue;
    const name = String(metric.name ?? "").toLowerCase();
    if (name !== "step_count" && name !== "steps") continue;
    for (const raw of arr(metric.data)) {
      if (!isObj(raw)) continue;
      const qty = num(raw.qty);
      const when = typeof raw.date === "string" ? raw.date : null;
      if (qty === null || !when) continue;
      const date = localDateOfTimestamp(when, userTz);
      if (!date) continue;
      out.steps.push({ sourceKey: "apple:hae", recordKey: when, localDate: date, count: Math.round(qty) });
    }
  }
  for (const raw of arr(data.workouts)) {
    if (!isObj(raw)) continue;
    const startRaw = raw.start;
    const start = parseTimestamp(startRaw);
    if (!start) continue;
    const end = parseTimestamp(raw.end);
    const durationSec = Math.round(num(raw.duration) ?? (end ? (end.getTime() - start.getTime()) / 1000 : 0));
    const hr = isObj(raw.heartRate) && isObj(raw.heartRate.avg) ? num(raw.heartRate.avg.qty) : num(raw.avgHeartRate);
    const name = raw.name ?? raw.workoutActivityType;
    out.activities.push({
      source: "apple",
      externalId: typeof raw.id === "string" && raw.id ? raw.id : `t:${String(startRaw)}|${String(name)}`,
      type: normalizeActivityType(name),
      rawType: name === undefined ? null : String(name),
      title: typeof raw.name === "string" ? raw.name : null,
      startTime: start,
      durationSec: Math.max(0, durationSec),
      distanceM: qtyToMeters(raw.distance),
      calories: qtyToKcal(raw.activeEnergyBurned ?? raw.activeEnergy),
      avgHr: hr,
      localDate: localDateOfTimestamp(String(startRaw), userTz) ?? localDate(start, userTz),
    });
  }
}

// ---------- Marrow (iOS) ----------

function marrowWorkout(raw: Json, userTz: string, now: Date): NormActivity | null {
  const startRaw = raw.start ?? raw.start_time;
  const start = parseTimestamp(startRaw);
  if (!start) return null;
  const end = parseTimestamp(raw.end ?? raw.end_time);
  const minutes = num(raw.duration_min);
  const durationSec = Math.round(minutes !== null ? minutes * 60 : end ? (end.getTime() - start.getTime()) / 1000 : 0);
  const km = num(raw.distance_km);
  const mi = num(raw.distance_mi);
  const m = num(raw.distance_m);
  const distanceM = km !== null ? km * 1000 : mi !== null ? mi * 1609.344 : m;
  const rawType = raw.activity ?? raw.type ?? raw.name;
  if (start.getTime() > now.getTime() + 60_000) return null;
  return {
    source: "apple",
    // Marrow sends no workout id; start + type is stable across its overlapping re-sends.
    externalId: typeof raw.id === "string" && raw.id ? raw.id : `t:${start.toISOString()}|${String(rawType)}`,
    type: normalizeActivityType(rawType),
    rawType: rawType === undefined ? null : String(rawType),
    title: null,
    startTime: start,
    durationSec: Math.max(0, durationSec),
    distanceM,
    calories: num(raw.kcal ?? raw.calories),
    avgHr: num(raw.avg_hr),
    localDate: localDateOfTimestamp(String(startRaw), userTz) ?? localDate(start, userTz),
  };
}

function marrowSteps(dateRaw: unknown, qtyRaw: unknown, userTz: string, today: string, out: ParseResult) {
  const qty = num(qtyRaw);
  if (qty === null || typeof dateRaw !== "string") return;
  // Plain days ("2026-12-14") are already local; parsing them as instants would shift them a day west of UTC.
  const date = DAY_RE.test(dateRaw.trim()) ? dateRaw.trim() : localDateOfTimestamp(dateRaw, userTz);
  if (!date || date > today) return;
  out.steps.push({ sourceKey: "apple:marrow", recordKey: `day:${date}`, localDate: date, count: Math.round(qty) });
}

function parseMarrow(body: Json, userTz: string, now: Date, out: ParseResult) {
  out.source = "apple";
  const today = localDate(now, userTz);
  if (Array.isArray(body.rows)) {
    const kind = String(body.kind ?? "").toLowerCase();
    for (const row of arr(body.rows)) {
      if (!isObj(row)) continue;
      const metric = String(row.metric ?? "").toLowerCase();
      if (metric === "step_count" || metric === "steps") marrowSteps(row.date, row.value ?? row.qty, userTz, today, out);
      else if (kind.startsWith("workout") || "activity" in row) {
        const a = marrowWorkout(row, userTz, now);
        if (a) out.activities.push(a);
      }
    }
  } else {
    const data = body.data as Json;
    for (const metric of arr(data.metrics)) {
      if (!isObj(metric)) continue;
      const name = String(metric.name ?? "").toLowerCase();
      if (name !== "step_count" && name !== "steps") continue;
      for (const d of arr(metric.data)) if (isObj(d)) marrowSteps(d.date, d.qty, userTz, today, out);
    }
    for (const raw of arr(data.workouts)) {
      if (!isObj(raw)) continue;
      const a = marrowWorkout(raw, userTz, now);
      if (a) out.activities.push(a);
    }
  }
  if (!out.steps.length && !out.activities.length) out.warnings.push("Marrow sent nothing this app uses. Pick Workouts or Health metrics (steps).");
}

// ---------- Simple JSON (iOS Shortcut or anything else) ----------

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseSimple(body: Json, userTz: string, now: Date, out: ParseResult) {
  out.source = String(body.platform ?? "ios").toLowerCase() === "android" ? "android" : "apple";
  if (typeof body.timezone === "string") out.timezone = body.timezone;
  const today = localDate(now, out.timezone ?? userTz);
  const sourceKey = `${out.source}:shortcut`;

  const pushDay = (dateRaw: unknown, stepsRaw: unknown) => {
    const count = num(stepsRaw);
    if (count === null) return;
    let date = today;
    if (typeof dateRaw === "string" && dateRaw.trim()) {
      const d = dateRaw.trim();
      date = DATE_RE.test(d) ? d : localDateOfTimestamp(d, out.timezone ?? userTz) ?? today;
    }
    if (date > today) {
      out.warnings.push(`Ignored steps for a future date (${date}).`);
      return;
    }
    // One daily total per day; a newer push for the same day replaces the old one.
    out.steps.push({ sourceKey, recordKey: `day:${date}`, localDate: date, count: Math.round(count) });
  };

  if (Array.isArray(body.steps)) {
    const nums = body.steps.map(num);
    if (nums.length && nums.every((n) => n !== null)) pushDay(body.date, nums.reduce((a, b) => a! + b!, 0));
  } else if ("steps" in body) pushDay(body.date, body.steps);
  for (const d of arr(body.days)) if (isObj(d)) pushDay(d.date, d.steps);

  for (const raw of arr(body.workouts)) {
    if (!isObj(raw)) continue;
    const startRaw = raw.start ?? raw.start_time ?? raw.date;
    const start = parseTimestamp(startRaw) ?? now;
    const minutes = num(raw.duration_min ?? raw.duration_minutes ?? raw.minutes);
    const seconds = num(raw.duration_seconds ?? raw.duration);
    const durationSec = Math.round(minutes !== null ? minutes * 60 : seconds ?? 0);
    const km = num(raw.distance_km);
    const meters = num(raw.distance_m ?? raw.distance_meters);
    const miles = num(raw.distance_mi);
    const distanceM = km !== null ? km * 1000 : meters !== null ? meters : miles !== null ? miles * 1609.344 : null;
    const rawType = raw.type ?? raw.name;
    out.activities.push({
      source: out.source,
      externalId: typeof raw.id === "string" && raw.id ? raw.id : `t:${start.toISOString()}|${String(rawType)}`,
      type: normalizeActivityType(rawType),
      rawType: rawType === undefined ? null : String(rawType),
      title: typeof raw.title === "string" ? raw.title : null,
      startTime: start,
      durationSec,
      distanceM,
      calories: num(raw.calories),
      avgHr: num(raw.avg_hr),
      localDate: typeof startRaw === "string" ? localDateOfTimestamp(startRaw, out.timezone ?? userTz) ?? localDate(start, userTz) : localDate(start, out.timezone ?? userTz),
    });
  }
  if (!out.steps.length && !out.activities.length) out.warnings.push("No steps or workouts found in the payload.");
}
