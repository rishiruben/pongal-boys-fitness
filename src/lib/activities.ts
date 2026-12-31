/**
 * Activity catalog and points table.
 *
 * Rates and per-session caps are copied from GoJoe's published tables:
 *   https://help.gojoe.com/en/articles/11929234-how-are-points-counted-towards-challenges
 *   https://help.gojoe.com/en/articles/9305737-what-are-activity-caps
 * Distance sports score by distance; when a distance sport arrives without a distance
 * (treadmill, indoor swim with no laps), it falls back to `fallbackMinPerPoint`.
 * To tune scoring, edit this file only — points are computed at read time.
 *
 * Competitions from 2027 on use the simple rules at the end of this file instead.
 */

export type ScoreMode = "distance" | "duration";

export interface ActivityKind {
  key: string;
  label: string;
  emoji: string;
  mode: ScoreMode;
  /** distance mode: km per point. duration mode: minutes per point. */
  perPoint: number;
  /** Max points one session of this activity can earn. */
  cap: number;
  /** Distance sports only: minutes per point when no distance was recorded. */
  fallbackMinPerPoint?: number;
  /** Shown first in pickers. */
  common?: boolean;
}

const D = (key: string, label: string, emoji: string, kmPerPoint: number, cap: number, fallbackMinPerPoint: number, common = false): ActivityKind =>
  ({ key, label, emoji, mode: "distance", perPoint: kmPerPoint, cap, fallbackMinPerPoint, common });
const T = (key: string, label: string, emoji: string, minPerPoint: number, cap: number, common = false): ActivityKind =>
  ({ key, label, emoji, mode: "duration", perPoint: minPerPoint, cap, common });

export const ACTIVITY_KINDS: ActivityKind[] = [
  // Distance-based (GoJoe)
  D("run", "Running", "🏃", 0.95, 55, 6, true),
  D("walk", "Walking", "🚶", 1, 30, 12, true),
  D("hike", "Hiking", "🥾", 0.85, 50, 12, true),
  D("ride", "Cycling", "🚴", 3, 60, 7.5, true),
  D("ebike", "Electric cycling", "🛵", 5, 20, 12),
  D("virtual_ride", "Virtual ride", "🚲", 3.2, 25, 6.67),
  D("swim", "Swimming", "🏊", 0.24, 55, 6, true),
  D("row", "Rowing", "🚣", 1.5, 27, 7.5),
  D("wheelchair", "Wheelchair", "♿", 1, 42, 12),
  D("handcycle", "Handcycling", "🦽", 2, 70, 8.57),
  // Duration-based (GoJoe)
  T("strength", "Gym", "🏋️", 10, 12, true),
  T("hiit", "HIIT", "🔥", 6, 10, true),
  T("yoga", "Yoga", "🧘", 10, 12, true),
  T("cricket", "Cricket", "🏏", 20, 15, true),
  T("badminton", "Badminton", "🏸", 8.57, 14, true),
  T("football", "Football", "⚽", 6.67, 18, true),
  T("tennis", "Tennis", "🎾", 6.67, 27, true),
  T("pickleball", "Pickleball", "🏓", 8.57, 14, true),
  T("spinning", "Indoor cycling", "🚴", 6.67, 14, true),
  T("cardio", "Cardio machine", "💓", 12, 10, true),
  T("dance", "Dance", "💃", 7.5, 16, true),
  T("basketball", "Basketball", "🏀", 6.67, 18),
  T("aerobics", "Aerobics / class", "🤸", 7.5, 20),
  T("barre", "Barre", "🩰", 10, 9),
  T("baseball", "Baseball / softball", "⚾", 20, 9),
  T("boxing", "Boxing", "🥊", 6.67, 20),
  T("calisthenics", "Calisthenics", "🤸", 8.57, 15),
  T("canoeing", "Canoeing", "🛶", 8.57, 28),
  T("climbing", "Climbing", "🧗", 10, 27),
  T("core", "Core workout", "🧱", 8.57, 7),
  T("crossfit", "CrossFit / bootcamp", "🏋️", 6.67, 14),
  T("fencing", "Fencing", "🤺", 7.5, 12),
  T("golf", "Golf", "⛳", 30, 10),
  T("gymnastics", "Gymnastics", "🤸", 7.5, 12),
  T("hockey", "Hockey", "🏑", 6.67, 18),
  T("kayaking", "Kayaking / paddling", "🛶", 8.57, 28),
  T("lacrosse", "Lacrosse", "🥍", 6.67, 18),
  T("martial_arts", "Martial arts", "🥋", 8.57, 14),
  T("mobility", "Mobility / stretching", "🙆", 12, 10),
  T("mtb", "Mountain biking", "🚵", 8.57, 20),
  T("padel", "Padel", "🎾", 6.67, 23),
  T("paddleboarding", "Paddleboarding", "🏄", 7.5, 16),
  T("pilates", "Pilates", "🧘", 10, 9),
  T("rugby", "Rugby", "🏉", 6.67, 18),
  T("sailing", "Sailing", "⛵", 10, 24),
  T("scuba", "Scuba diving", "🤿", 10, 12),
  T("skateboarding", "Skateboarding", "🛹", 8.57, 14),
  T("skating", "Skating", "⛸️", 7.5, 16),
  T("skiing", "Skiing", "⛷️", 15, 20),
  T("snowboarding", "Snowboarding", "🏂", 15, 16),
  T("squash", "Squash / racquetball", "🎾", 6.67, 18),
  T("stairs", "Stair climbing", "🪜", 6.67, 14),
  T("surfing", "Surfing", "🏄", 10, 18),
  T("table_tennis", "Table tennis", "🏓", 10, 12),
  T("frisbee", "Ultimate frisbee", "🥏", 7.5, 16),
  T("volleyball", "Volleyball", "🏐", 7.5, 16),
  T("water_polo", "Water polo", "🤽", 6.67, 14),
  T("other", "Other workout", "✨", 60, 8),
];

/** Daily steps: 1,315 steps = 1 point, capped at 20 points a day (GoJoe). */
export const STEPS_PER_POINT = 1315;
export const STEPS_DAILY_CAP = 20;

/**
 * Which rules a competition has. It keeps them for good, so a finished one never changes:
 * "gojoe" is the table above, "simple" counts steps above a bar and minutes, whatever the sport.
 */
export type Rules = "gojoe" | "simple";
export const rulesFor = (startDate: string): Rules => (startDate >= "2027-01-01" ? "simple" : "gojoe");

/** Points that make a day count towards a streak. In the simple rules that is 6,000 steps or 15 minutes of exercise. */
export const GOAL: Record<Rules, number> = { gojoe: 5, simple: 3 };
/** The first steps of a day earn nothing in the simple rules, because nearly everyone walks them anyway. */
export const STEP_BAR = 3000;
export const STEPS_PER_POINT_ABOVE = 1000;
/** A day stops here in the simple rules, so one wrong reading can't decide a month. */
export const DAY_LIMIT = 20;

/** Walks and hikes are also in the day's steps, so the simple rules count them only once. */
export const isOnFoot = (type: string) => type === "walk" || type === "hike";
export const minutesPerPoint = (type: string) => (isOnFoot(type) ? 10 : 5);

const BY_KEY = new Map(ACTIVITY_KINDS.map((k) => [k.key, k]));

export function getKind(key: string): ActivityKind {
  return BY_KEY.get(key) ?? BY_KEY.get("other")!;
}

/**
 * Aliases from Strava sport types, Apple HealthKit workout names, Health Connect
 * exercise names and plain English, keyed by lowercase alphanumerics only.
 */
const ALIASES: Record<string, string[]> = {
  run: ["run", "running", "outdoorrun", "indoorrun", "trailrun", "virtualrun", "treadmill", "runningtreadmill", "treadmillrun", "trackandfield", "jog", "jogging"],
  walk: ["walk", "walking", "outdoorwalk", "indoorwalk", "treadmillwalk"],
  hike: ["hike", "hiking", "snowshoe", "snowshoeing"],
  ride: ["ride", "cycling", "biking", "bike", "outdoorcycle", "outdoorcycling", "gravelride", "roadride", "velomobile", "cycle"],
  ebike: ["ebikeride", "emountainbikeride", "electriccycling", "ebike"],
  virtual_ride: ["virtualride", "zwift"],
  swim: ["swim", "swimming", "poolswim", "openwaterswim", "swimmingpool", "swimmingopenwater"],
  row: ["row", "rowing", "rower", "rowingmachine", "virtualrow", "indoorrow"],
  wheelchair: ["wheelchair", "wheelchairwalkpace", "wheelchairrunpace"],
  handcycle: ["handcycle", "handcycling"],
  strength: ["strength", "strengthtraining", "weighttraining", "traditionalstrengthtraining", "functionalstrengthtraining", "weightlifting", "gym", "weights", "benchpress", "deadlift", "squat", "latpulldown", "barbellshoulderpress"],
  hiit: ["hiit", "highintensityintervaltraining", "jumprope", "jumpingjack", "circuittraining", "burpee"],
  yoga: ["yoga", "mindandbody", "taichi"],
  cricket: ["cricket"],
  badminton: ["badminton"],
  football: ["football", "soccer", "americanfootball", "australianfootball", "footballamerican", "footballaustralian", "handball", "futsal"],
  tennis: ["tennis"],
  pickleball: ["pickleball"],
  spinning: ["spinning", "spin", "indoorcycle", "indoorcycling", "bikingstationary", "stationarybike", "peloton"],
  cardio: ["cardio", "mixedcardio", "elliptical", "fitnessgaming", "waterfitness"],
  dance: ["dance", "dancing", "socialdance", "cardiodance", "zumba"],
  basketball: ["basketball"],
  aerobics: ["aerobics", "exerciseclass", "steptraining"],
  barre: ["barre"],
  baseball: ["baseball", "softball"],
  boxing: ["boxing", "kickboxing"],
  calisthenics: ["calisthenics", "bodyweight", "backextension", "benchsitup", "crunch", "lunge", "plank", "forwardtwist", "uppertwist"],
  canoeing: ["canoeing", "canoe"],
  climbing: ["climbing", "rockclimbing", "bouldering"],
  core: ["core", "coretraining", "coreworkout"],
  crossfit: ["crossfit", "crosstraining", "bootcamp"],
  fencing: ["fencing"],
  golf: ["golf"],
  gymnastics: ["gymnastics"],
  hockey: ["hockey", "icehockey", "rollerhockey", "fieldhockey"],
  kayaking: ["kayaking", "paddling", "paddlesports"],
  lacrosse: ["lacrosse"],
  martial_arts: ["martialarts", "wrestling", "karate", "judo", "taekwondo", "kalaripayattu"],
  mobility: ["mobility", "flexibility", "stretching", "cooldown", "preparationandrecovery"],
  mtb: ["mtb", "mountainbikeride", "mountainbiking", "mountainbike"],
  padel: ["padel"],
  paddleboarding: ["paddleboarding", "standuppaddling", "sup"],
  pilates: ["pilates"],
  rugby: ["rugby"],
  sailing: ["sailing", "sail", "windsurf", "kitesurf"],
  scuba: ["scuba", "scubadiving", "underwaterdiving"],
  skateboarding: ["skateboarding", "skateboard"],
  skating: ["skating", "iceskate", "inlineskate", "iceskating", "rollerskating"],
  skiing: ["skiing", "alpineski", "backcountryski", "nordicski", "downhillskiing", "crosscountryskiing", "snowsports"],
  snowboarding: ["snowboarding", "snowboard"],
  squash: ["squash", "racquetball"],
  stairs: ["stairs", "stairstepper", "stairclimbing", "stairclimbingmachine", "stepclimbing"],
  surfing: ["surfing", "surf"],
  table_tennis: ["tabletennis", "pingpong"],
  frisbee: ["frisbee", "ultimate", "ultimatefrisbee", "discsports", "frisbeedisc"],
  volleyball: ["volleyball"],
  water_polo: ["waterpolo"],
  other: ["other", "workout", "otherworkout", "unknown", "play"],
};

const ALIAS_INDEX = new Map<string, string>();
for (const [key, names] of Object.entries(ALIASES)) for (const n of names) ALIAS_INDEX.set(n, key);
for (const k of ACTIVITY_KINDS) ALIAS_INDEX.set(k.key.replace(/_/g, ""), k.key);

/** Health Connect ExerciseSessionRecord integer codes → names (androidx ExerciseSessionRecord.kt). */
const HEALTH_CONNECT_CODES: Record<number, string> = {
  0: "workout", 2: "badminton", 4: "baseball", 5: "basketball", 8: "biking", 9: "biking_stationary",
  10: "boot_camp", 11: "boxing", 13: "calisthenics", 14: "cricket", 16: "dancing", 25: "elliptical",
  26: "exercise_class", 27: "fencing", 28: "football_american", 29: "football_australian",
  31: "frisbee_disc", 32: "golf", 33: "guided_breathing", 34: "gymnastics", 35: "handball", 36: "jump_rope",
  37: "hiking", 38: "ice_hockey", 39: "ice_skating", 44: "martial_arts", 46: "paddling", 48: "pilates",
  50: "racquetball", 51: "rock_climbing", 52: "roller_hockey", 53: "rowing", 54: "rowing_machine",
  55: "rugby", 56: "running", 57: "running_treadmill", 58: "sailing", 59: "scuba_diving", 60: "skating",
  61: "skiing", 62: "snowboarding", 63: "snowshoeing", 64: "soccer", 65: "softball", 66: "squash",
  68: "stair_climbing", 69: "stair_climbing_machine", 70: "strength_training", 71: "stretching",
  72: "surfing", 73: "swimming_open_water", 74: "swimming_pool", 75: "table_tennis", 76: "tennis",
  78: "volleyball", 79: "walking", 80: "water_polo", 81: "weightlifting", 82: "wheelchair", 83: "yoga",
};

/**
 * Map any source's activity type label to a catalog key. Unknown labels become "other".
 * Accepts e.g. "Run", "TrailRun", "HKWorkoutActivityTypeRunning", "Outdoor Run",
 * "EXERCISE_TYPE_RUNNING", "RUNNING", "56", "running_treadmill".
 */
export function normalizeActivityType(raw: unknown): string {
  if (raw === null || raw === undefined) return "other";
  let s = String(raw).trim();
  if (/^\d+$/.test(s)) s = HEALTH_CONNECT_CODES[Number(s)] ?? "other";
  let k = s.toLowerCase().replace(/^hkworkoutactivitytype/, "").replace(/^exercise_type_/, "").replace(/[^a-z0-9]/g, "");
  k = k.replace(/^hkworkoutactivitytype/, "");
  const direct = ALIAS_INDEX.get(k);
  if (direct) return direct;
  // Loose contains-matching for labels like "Morning Run" or "Indoor Walk (Treadmill)".
  const loose: [RegExp, string][] = [
    [/treadmill|run|jog/, "run"], [/walk/, "walk"], [/hik/, "hike"], [/swim/, "swim"],
    [/spin|indoorcycl|stationary/, "spinning"], [/mountainbik/, "mtb"], [/cycl|bike|ride/, "ride"],
    [/row/, "row"], [/strength|weight|gym|lift/, "strength"], [/hiit|interval/, "hiit"],
    [/yoga/, "yoga"], [/pilates/, "pilates"], [/danc/, "dance"], [/cricket/, "cricket"],
    [/badminton/, "badminton"], [/tennis/, "tennis"], [/soccer|football/, "football"], [/stair/, "stairs"],
    [/elliptical|cardio/, "cardio"], [/stretch|mobility|flexib/, "mobility"], [/core/, "core"],
  ];
  for (const [re, key] of loose) if (re.test(k)) return key;
  return "other";
}

export function pickerKinds(): ActivityKind[] {
  const common = ACTIVITY_KINDS.filter((k) => k.common);
  const rest = ACTIVITY_KINDS.filter((k) => !k.common).sort((a, b) => a.label.localeCompare(b.label));
  return [...common, ...rest];
}
