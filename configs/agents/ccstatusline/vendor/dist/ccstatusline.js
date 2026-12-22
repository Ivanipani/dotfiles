#!/usr/bin/env node
import {
  source_default,
  getVisibleText,
  replaceSpacesForOutput,
  updateColorMap,
  prefetchClaudeStatusIfNeeded,
  ZERO_COMPACTION_STATS,
  withCacheLock,
  getPackageVersion,
  getTerminalWidth,
  isHidden,
  resolveExecutable,
  sanitizeTerminalText,
  GIT_REVIEW_REFRESH_FLAG,
  refreshGitReviewCacheFromCli,
  buildConfigWarningBadge,
  countPowerlineStartCapSlots,
  preRenderAllWidgets,
  calculateMaxWidthsFromPreRendered,
  renderStatusLine,
  SESSION_UNDER_LIMIT_HIDEABLE_STATE,
  SESSION_AT_LIMIT_HIDEABLE_STATE,
  isAtSessionLimit,
  getClaudeConfigDir,
  setUsageField,
  WEEKLY_MODEL_USAGE_BUCKETS,
  isStaleUsageFallback,
  getUsageFetchedAtMs,
  getUsageLoginFingerprint,
  getUsageAccountKey,
  fetchUsageData,
  lookUpUsageAccount,
  fetchAccountEmail,
  iterateJsonlLinesReverseSync,
  parseJsonlLine,
  getTranscriptAnalysis,
  getWidgetSpeedWindowSeconds,
  isWidgetSpeedWindowEnabled,
  getConfigLoadError,
  initConfigPath,
  loadSettings,
  saveSettings
} from "./ccstatusline-78jxrt1v.js";
import {
  string,
  number,
  boolean,
  array,
  object,
  looseObject,
  union,
  record,
  preprocess
} from "./ccstatusline-er9fa25f.js";
import {
  advanceGlobalPowerlineThemeIndex,
  advanceGlobalSeparatorIndex
} from "./ccstatusline-71188a0p.js";

// src/types/StatusJSON.ts
var CoercedNumberSchema = preprocess((value) => {
  if (typeof value !== "string") {
    return value;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return value;
  }
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : value;
}, number());
var RateLimitPeriodSchema = object({
  used_percentage: CoercedNumberSchema.nullable().optional(),
  resets_at: CoercedNumberSchema.nullable().optional()
});
var SpendLimitSchema = RateLimitPeriodSchema.extend({
  used_usd: CoercedNumberSchema.nullable().optional(),
  limit_usd: CoercedNumberSchema.nullable().optional(),
  period: string().nullable().optional()
});
function tolerant(schema) {
  return schema.nullable().optional().catch(undefined);
}
var LastMissCauseSchema = looseObject({
  causes: array(string()).catch([]),
  tools_added: tolerant(CoercedNumberSchema),
  tools_removed: tolerant(CoercedNumberSchema),
  system_char_delta: tolerant(CoercedNumberSchema)
});
var PromptCacheSchema = object({
  warm: tolerant(boolean()),
  caching_observed: tolerant(boolean()),
  ttl: tolerant(string()),
  expires_at: tolerant(CoercedNumberSchema),
  requests: tolerant(CoercedNumberSchema),
  misses: tolerant(CoercedNumberSchema),
  expected_rebuilds: tolerant(CoercedNumberSchema),
  hit_ratio: tolerant(CoercedNumberSchema),
  cache_write_tokens: tolerant(CoercedNumberSchema),
  miss_recache_tokens: tolerant(CoercedNumberSchema),
  last_miss_at: tolerant(CoercedNumberSchema),
  last_miss_cause: tolerant(LastMissCauseSchema),
  miss_causes: tolerant(record(string(), CoercedNumberSchema)),
  recache_tokens_if_cold: tolerant(CoercedNumberSchema)
});
var StatusJSONSchema = looseObject({
  hook_event_name: string().optional(),
  session_id: string().optional(),
  transcript_path: string().optional(),
  cwd: string().optional(),
  model: union([
    string(),
    object({
      id: string().optional(),
      display_name: string().optional()
    })
  ]).optional(),
  workspace: object({
    current_dir: string().optional(),
    project_dir: string().optional()
  }).nullable().optional(),
  version: string().nullable().optional(),
  output_style: object({ name: string().optional() }).nullable().optional(),
  effort: object({ level: string().nullable().optional() }).nullable().optional(),
  cost: object({
    total_cost_usd: CoercedNumberSchema.optional(),
    total_duration_ms: CoercedNumberSchema.optional(),
    total_api_duration_ms: CoercedNumberSchema.optional(),
    total_lines_added: CoercedNumberSchema.optional(),
    total_lines_removed: CoercedNumberSchema.optional()
  }).nullable().optional(),
  context_window: object({
    context_window_size: CoercedNumberSchema.nullable().optional(),
    total_input_tokens: CoercedNumberSchema.nullable().optional(),
    total_output_tokens: CoercedNumberSchema.nullable().optional(),
    current_usage: union([
      CoercedNumberSchema,
      object({
        input_tokens: CoercedNumberSchema.optional(),
        output_tokens: CoercedNumberSchema.optional(),
        cache_creation_input_tokens: CoercedNumberSchema.optional(),
        cache_read_input_tokens: CoercedNumberSchema.optional()
      })
    ]).nullable().optional(),
    used_percentage: CoercedNumberSchema.nullable().optional(),
    remaining_percentage: CoercedNumberSchema.nullable().optional()
  }).nullable().optional(),
  vim: object({ mode: string().optional() }).nullable().optional(),
  fast_mode: boolean().nullable().optional().catch(undefined),
  worktree: object({
    name: string().optional(),
    path: string().optional(),
    branch: string().optional(),
    original_cwd: string().optional(),
    original_branch: string().optional()
  }).nullable().optional(),
  prompt_cache: tolerant(PromptCacheSchema),
  rate_limits: object({
    five_hour: RateLimitPeriodSchema.optional(),
    seven_day: RateLimitPeriodSchema.optional(),
    seven_day_sonnet: RateLimitPeriodSchema.nullable().optional(),
    seven_day_opus: RateLimitPeriodSchema.nullable().optional(),
    spend_limit: SpendLimitSchema.nullable().optional()
  }).nullable().optional()
});

// src/utils/hook-handler.ts
import * as fs2 from "node:fs";
import * as path2 from "node:path";

// src/utils/skills.ts
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
var EMPTY = { totalInvocations: 0, uniqueSkills: [], lastSkill: null };
function getSkillsDir() {
  return path.join(os.homedir(), ".cache", "ccstatusline", "skills");
}
var SAFE_SESSION_ID = /^[A-Za-z0-9_-]+$/;
function getSkillsFilePath(sessionId) {
  if (!SAFE_SESSION_ID.test(sessionId)) {
    return null;
  }
  return path.join(getSkillsDir(), `skills-${sessionId}.jsonl`);
}
function getSkillsMetrics(sessionId) {
  const filePath = getSkillsFilePath(sessionId);
  if (!filePath || !fs.existsSync(filePath)) {
    return EMPTY;
  }
  try {
    const invocations = fs.readFileSync(filePath, "utf-8").trim().split(`
`).filter((line) => line.trim()).map((line) => {
      try {
        return JSON.parse(line);
      } catch {
        return null;
      }
    }).filter((e) => e !== null && typeof e.skill === "string" && typeof e.session_id === "string");
    if (invocations.length === 0) {
      return EMPTY;
    }
    const uniqueSkills = [];
    const seenSkills = new Set;
    for (let i = invocations.length - 1;i >= 0; i--) {
      const skill = invocations[i]?.skill;
      if (skill && !seenSkills.has(skill)) {
        seenSkills.add(skill);
        uniqueSkills.push(skill);
      }
    }
    return {
      totalInvocations: invocations.length,
      uniqueSkills,
      lastSkill: invocations[invocations.length - 1]?.skill ?? null
    };
  } catch {
    return EMPTY;
  }
}

// src/utils/hook-handler.ts
function handleHookInput(input) {
  if (!input) {
    return;
  }
  try {
    const data = JSON.parse(input);
    const sessionId = data.session_id;
    if (!sessionId) {
      return;
    }
    let skillName = "";
    if (data.hook_event_name === "PreToolUse" && data.tool_name === "Skill") {
      skillName = data.tool_input?.skill ?? "";
    } else if (data.hook_event_name === "UserPromptSubmit") {
      const match = /^\/([a-zA-Z0-9_:-]+)(?:\s|$)/.exec(data.prompt ?? "");
      if (match) {
        skillName = match[1] ?? "";
      }
    }
    if (!skillName) {
      return;
    }
    const filePath = getSkillsFilePath(sessionId);
    if (!filePath) {
      return;
    }
    fs2.mkdirSync(path2.dirname(filePath), { recursive: true });
    const entry = JSON.stringify({
      timestamp: new Date().toISOString(),
      session_id: sessionId,
      skill: skillName,
      source: data.hook_event_name
    });
    fs2.appendFileSync(filePath, entry + `
`);
  } catch {}
}

// src/utils/session-forecast.ts
var SESSION_WINDOW_MS = 5 * 60 * 60 * 1000;
var LOOKBACK_MS = 30 * 60 * 1000;
var MIN_SPAN_MS = 10 * 60 * 1000;
var FUTURE_TOLERANCE_MS = 60 * 1000;
function getKnownPoints({ readings, nowMs, resetAtMs, percent }) {
  const windowStartMs = resetAtMs - SESSION_WINDOW_MS;
  const points = [{ timeMs: windowStartMs, percent: 0 }];
  for (const [firstSeenMs, lastSeenMs, readingPercent] of readings) {
    if (firstSeenMs > nowMs + FUTURE_TOLERANCE_MS) {
      continue;
    }
    for (const timeMs of [firstSeenMs, Math.min(lastSeenMs, nowMs)]) {
      if (timeMs >= windowStartMs) {
        points.push({ timeMs, percent: readingPercent });
      }
    }
  }
  points.push({ timeMs: nowMs, percent });
  return points.sort((a, b) => a.timeMs - b.timeMs);
}
function getCurrentPercent({ readings, nowMs, percent }) {
  const seenPercents = readings.filter(([firstSeenMs]) => firstSeenMs <= nowMs + FUTURE_TOLERANCE_MS).map(([, , readingPercent]) => readingPercent);
  return Math.max(percent, ...seenPercents);
}
function percentAt(points, timeMs) {
  let before;
  for (const point of points) {
    if (point.timeMs > timeMs && before) {
      return before.percent + (point.percent - before.percent) * (timeMs - before.timeMs) / (point.timeMs - before.timeMs);
    }
    before = point;
  }
  return before?.percent ?? 0;
}
function forecastSessionUsage(input) {
  const { nowMs, resetAtMs } = input;
  const percent = getCurrentPercent(input);
  const leftMs = resetAtMs - nowMs;
  if (leftMs <= 0 || percent >= 100) {
    return null;
  }
  const startMs = Math.max(nowMs - LOOKBACK_MS, resetAtMs - SESSION_WINDOW_MS);
  const spanMs = nowMs - startMs;
  if (spanMs < MIN_SPAN_MS) {
    return null;
  }
  const rise = percent - percentAt(getKnownPoints({ ...input, percent }), startMs);
  if (rise <= 0) {
    return null;
  }
  const projectedPercent = percent + rise * leftMs / spanMs;
  const msToLimit = (100 - percent) * spanMs / rise;
  return {
    currentPercent: percent,
    projectedPercent: Math.min(100, projectedPercent),
    limitInMs: msToLimit < leftMs ? msToLimit : null
  };
}

// src/utils/session-usage-history.ts
import * as fs3 from "node:fs";
import * as os2 from "node:os";
import * as path3 from "node:path";
var HISTORY_SCHEMA_VERSION = 1;
var WINDOW_MATCH_MS = 60 * 1000;
var LAST_SEEN_WRITE_INTERVAL_MS = 60 * 1000;
var ORPHANED_TEMP_FILE_AGE_MS = 60 * 1000;
var STALE_LOCK_AGE_MS = 10 * 1000;
var SYNTHETIC_MODEL = "<synthetic>";
function getLastResponseAtMs(transcriptPath) {
  if (transcriptPath === undefined) {
    return;
  }
  try {
    for (const line of iterateJsonlLinesReverseSync(transcriptPath)) {
      const entry = parseJsonlLine(line);
      if (entry?.type !== "assistant" || entry.isApiErrorMessage === true || entry.message?.model === SYNTHETIC_MODEL) {
        continue;
      }
      const timestampMs = typeof entry.timestamp === "string" ? Date.parse(entry.timestamp) : Number.NaN;
      if (Number.isFinite(timestampMs)) {
        return timestampMs;
      }
    }
  } catch {
    return;
  }
  return;
}
function getDefaultSessionUsageHistoryDeps(payload, usageData) {
  const observedAtMs = usageData?.sessionUsageObservedAtMs;
  const defaultPercentSeenAt = typeof payload?.rate_limits?.five_hour?.used_percentage === "number" ? () => getLastResponseAtMs(payload.transcript_path) : getUsageFetchedAtMs;
  return {
    readFileSync: (p) => fs3.readFileSync(p, "utf-8"),
    writeFileSync: (p, data) => {
      fs3.writeFileSync(p, data, "utf-8");
    },
    createFileExclusiveSync: (p) => {
      fs3.writeFileSync(p, "", { flag: "wx" });
    },
    renameSync: (from, to) => {
      fs3.renameSync(from, to);
    },
    unlinkSync: (p) => {
      fs3.unlinkSync(p);
    },
    readdirSync: (p) => fs3.readdirSync(p),
    statSync: (p) => fs3.statSync(p),
    mkdirSync: (p) => {
      fs3.mkdirSync(p, { recursive: true });
    },
    now: () => Date.now(),
    percentSeenAt: observedAtMs === undefined ? defaultPercentSeenAt : () => observedAtMs,
    loginFingerprint: getUsageLoginFingerprint,
    cachePath: path3.join(os2.homedir(), ".cache", "ccstatusline", "session-usage-history.json")
  };
}
function isReading(value) {
  return Array.isArray(value) && value.length === 3 && value.every((part) => typeof part === "number" && Number.isFinite(part));
}
function isUsageWindow(value) {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const usageWindow = value;
  return typeof usageWindow.resetAt === "number" && Array.isArray(usageWindow.readings) && usageWindow.readings.every(isReading);
}
function readHistory(deps) {
  const empty = { version: HISTORY_SCHEMA_VERSION, profiles: {} };
  try {
    const parsed = JSON.parse(deps.readFileSync(deps.cachePath));
    if (typeof parsed !== "object" || parsed === null) {
      return empty;
    }
    const data = parsed;
    if (data.version !== HISTORY_SCHEMA_VERSION || typeof data.profiles !== "object" || data.profiles === null) {
      return empty;
    }
    const profiles = {};
    for (const [key, windows] of Object.entries(data.profiles)) {
      if (Array.isArray(windows)) {
        profiles[key] = windows.filter(isUsageWindow);
      }
    }
    return { version: HISTORY_SCHEMA_VERSION, profiles };
  } catch {
    return empty;
  }
}
function pruneWindows(windows, nowMs) {
  const lookbackStartMs = nowMs - LOOKBACK_MS;
  return windows.filter((usageWindow) => usageWindow.resetAt > nowMs).map((usageWindow) => {
    const readings = usageWindow.readings.filter(([firstSeenMs]) => firstSeenMs <= nowMs + FUTURE_TOLERANCE_MS);
    let keepFrom = 0;
    for (let index = 0;index < readings.length; index++) {
      if ((readings[index]?.[0] ?? Number.POSITIVE_INFINITY) <= lookbackStartMs) {
        keepFrom = index;
      }
    }
    return { resetAt: usageWindow.resetAt, readings: readings.slice(keepFrom) };
  });
}
function getSeenAtLookup(deps, nowMs) {
  let looked = false;
  let seenAtMs;
  return () => {
    if (!looked) {
      looked = true;
      seenAtMs = deps.percentSeenAt ? deps.percentSeenAt() : nowMs;
      seenAtMs = seenAtMs !== undefined && Number.isFinite(seenAtMs) ? Math.min(nowMs, seenAtMs) : undefined;
    }
    return seenAtMs;
  };
}
function removeOrphanedTempFiles(deps, nowMs) {
  const dir = path3.dirname(deps.cachePath);
  const prefix = `${path3.basename(deps.cachePath)}.`;
  let names;
  try {
    names = deps.readdirSync(dir);
  } catch {
    return;
  }
  for (const name of names) {
    if (!name.startsWith(prefix) || !/^\d+\.tmp$/.test(name.slice(prefix.length))) {
      continue;
    }
    const tempPath = path3.join(dir, name);
    try {
      if (nowMs - deps.statSync(tempPath).mtimeMs >= ORPHANED_TEMP_FILE_AGE_MS) {
        deps.unlinkSync(tempPath);
      }
    } catch {}
  }
}
function addReading(history, profileKey, resetAtMs, percent, nowMs, seenAt) {
  const profiles = {};
  for (const [key, windows] of Object.entries(history.profiles)) {
    const kept = pruneWindows(windows, nowMs);
    if (kept.length > 0) {
      profiles[key] = kept;
    }
  }
  const windows = profiles[profileKey] ?? [];
  let usageWindow = windows.find((candidate) => Math.abs(candidate.resetAt - resetAtMs) <= WINDOW_MATCH_MS);
  if (!usageWindow) {
    usageWindow = { resetAt: resetAtMs, readings: [] };
    windows.push(usageWindow);
  }
  profiles[profileKey] = windows;
  const readings = usageWindow.readings;
  const last = readings[readings.length - 1];
  if (last !== undefined && percent < last[2]) {
    return { profiles, readings, changed: false };
  }
  if (last?.[2] !== percent) {
    const firstSeenMs = Math.max(seenAt() ?? nowMs, last?.[1] ?? Number.NEGATIVE_INFINITY);
    readings.push([firstSeenMs, firstSeenMs, percent]);
    return { profiles, readings, changed: true };
  }
  if (nowMs - last[1] < LAST_SEEN_WRITE_INTERVAL_MS) {
    return { profiles, readings, changed: false };
  }
  const lastSeenMs = seenAt() ?? last[1];
  if (lastSeenMs - last[1] < LAST_SEEN_WRITE_INTERVAL_MS) {
    return { profiles, readings, changed: false };
  }
  last[1] = lastSeenMs;
  return { profiles, readings, changed: true };
}
function lockHistory(deps, nowMs) {
  const lockPath = `${deps.cachePath}.lock`;
  try {
    deps.mkdirSync(path3.dirname(deps.cachePath));
    deps.createFileExclusiveSync(lockPath);
    return true;
  } catch {}
  try {
    if (Math.abs(nowMs - deps.statSync(lockPath).mtimeMs) < STALE_LOCK_AGE_MS) {
      return false;
    }
    deps.unlinkSync(lockPath);
    deps.createFileExclusiveSync(lockPath);
    return true;
  } catch {
    return false;
  }
}
function unlockHistory(deps) {
  try {
    deps.unlinkSync(`${deps.cachePath}.lock`);
  } catch {}
}
function writeHistory(deps, profiles) {
  const tempPath = `${deps.cachePath}.${process.pid}.tmp`;
  try {
    const history = { version: HISTORY_SCHEMA_VERSION, profiles };
    deps.writeFileSync(tempPath, JSON.stringify(history));
    deps.renameSync(tempPath, deps.cachePath);
  } catch {
    try {
      deps.unlinkSync(tempPath);
    } catch {}
  }
}
function recordSessionUsageReading(profileKey, resetAtMs, percent, deps = getDefaultSessionUsageHistoryDeps()) {
  const nowMs = deps.now();
  const clampedPercent = Math.max(0, Math.min(100, percent));
  const seenAt = getSeenAtLookup(deps, nowMs);
  const unlocked = addReading(readHistory(deps), profileKey, resetAtMs, clampedPercent, nowMs, seenAt);
  if (!unlocked.changed || !lockHistory(deps, nowMs)) {
    return unlocked.readings;
  }
  try {
    const locked = addReading(readHistory(deps), profileKey, resetAtMs, clampedPercent, nowMs, seenAt);
    if (locked.changed) {
      writeHistory(deps, locked.profiles);
      removeOrphanedTempFiles(deps, nowMs);
    }
    return locked.readings;
  } finally {
    unlockHistory(deps);
  }
}

// src/utils/session-forecast-prefetch.ts
var SESSION_FORECAST_WIDGET_TYPES = new Set(["block-forecast", "block-limit-timer"]);
function computeSessionForecastIfNeeded(lines, usageData, deps = getDefaultSessionUsageHistoryDeps()) {
  if (!lines.some((line) => line.some((item) => SESSION_FORECAST_WIDGET_TYPES.has(item.type)))) {
    return null;
  }
  const percent = usageData?.sessionUsage;
  const resetAtMs = usageData?.sessionResetAt === undefined ? Number.NaN : Date.parse(usageData.sessionResetAt);
  const nowMs = deps.now();
  if (percent === undefined || !Number.isFinite(resetAtMs) || resetAtMs <= nowMs) {
    return null;
  }
  const clampedPercent = Math.max(0, Math.min(100, percent));
  const login = deps.loginFingerprint?.() ?? null;
  const profileKey = login === null ? getClaudeConfigDir() : `${getClaudeConfigDir()}#${login}`;
  const readings = recordSessionUsageReading(profileKey, resetAtMs, clampedPercent, deps);
  if (isAtSessionLimit({ usageData })) {
    return null;
  }
  return forecastSessionUsage({ readings, nowMs, resetAtMs, percent: clampedPercent });
}

// src/utils/daily-state.ts
import * as fs4 from "node:fs";
import * as os3 from "node:os";
import * as path4 from "node:path";
var STATE_VERSION = 1;
var DAY_MS = 24 * 60 * 60 * 1000;
var defaultDeps = {
  readFileSync: (p) => fs4.readFileSync(p, "utf-8"),
  writeFileSync: (p, data) => {
    fs4.writeFileSync(p, data, "utf-8");
  },
  renameSync: (from, to) => {
    fs4.renameSync(from, to);
  },
  unlinkSync: (p) => {
    fs4.unlinkSync(p);
  },
  readdirSync: (p) => fs4.readdirSync(p),
  statSync: (p) => fs4.statSync(p),
  mkdirSync: (p) => {
    fs4.mkdirSync(p, { recursive: true });
  },
  now: () => Date.now(),
  statePath: path4.join(os3.homedir(), ".cache", "ccstatusline", "daily.json")
};
function utcDayKey(nowMs) {
  return new Date(nowMs).toISOString().slice(0, 10);
}
function previousUtcDayKey(nowMs) {
  return utcDayKey(nowMs - DAY_MS);
}
function isFiniteNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}
function isSpendDayRecord(value) {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const entry = value;
  return typeof entry.day === "string" && isFiniteNumber(entry.baselineUsed) && typeof entry.lastSeenDay === "string" && isFiniteNumber(entry.lastSeenUsed) && isFiniteNumber(entry.lastSeenAt);
}
function emptyState() {
  return { version: STATE_VERSION, spend: {} };
}
function readDailyState(deps = defaultDeps) {
  try {
    const parsed = JSON.parse(deps.readFileSync(deps.statePath));
    if (typeof parsed !== "object" || parsed === null) {
      return emptyState();
    }
    const data = parsed;
    if (data.version !== STATE_VERSION || typeof data.spend !== "object" || data.spend === null) {
      return emptyState();
    }
    const spend = {};
    for (const [key, value] of Object.entries(data.spend)) {
      if (isSpendDayRecord(value)) {
        spend[key] = value;
      }
    }
    return { version: STATE_VERSION, spend };
  } catch {
    return emptyState();
  }
}
function prune(state, nowMs) {
  const oldestKept = previousUtcDayKey(nowMs);
  const spend = Object.fromEntries(Object.entries(state.spend).filter(([, entry]) => entry.lastSeenDay >= oldestKept));
  return { ...state, spend };
}
var ORPHANED_TEMP_FILE_AGE_MS2 = 60 * 1000;
function removeOrphanedTempFiles2(deps, nowMs) {
  const { readdirSync, statSync, unlinkSync } = deps;
  if (!readdirSync || !statSync || !unlinkSync) {
    return;
  }
  const dir = path4.dirname(deps.statePath);
  const prefix = `${path4.basename(deps.statePath)}.`;
  let names;
  try {
    names = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of names) {
    if (!name.startsWith(prefix) || !/^\d+\.tmp$/.test(name.slice(prefix.length))) {
      continue;
    }
    const tempPath = path4.join(dir, name);
    try {
      if (nowMs - statSync(tempPath).mtimeMs >= ORPHANED_TEMP_FILE_AGE_MS2) {
        unlinkSync(tempPath);
      }
    } catch {}
  }
}
function updateDailyState(update, deps = defaultDeps) {
  let ran = false;
  try {
    deps.mkdirSync(path4.dirname(deps.statePath));
    withCacheLock(deps.statePath, () => {
      ran = true;
      const next = update(readDailyState(deps));
      if (next === null) {
        return;
      }
      const tempPath = `${deps.statePath}.${process.pid}.tmp`;
      try {
        deps.writeFileSync(tempPath, JSON.stringify(prune(next, deps.now())));
        deps.renameSync(tempPath, deps.statePath);
      } catch {
        try {
          deps.unlinkSync?.(tempPath);
        } catch {}
      }
      removeOrphanedTempFiles2(deps, deps.now());
    });
  } catch {}
  return ran;
}

// src/utils/daily-spend.ts
function advanceSpendRecord(record, used, fetchedAtMs) {
  if (record && fetchedAtMs < record.lastSeenAt) {
    return record;
  }
  const day = utcDayKey(fetchedAtMs);
  const seen = { lastSeenDay: day, lastSeenUsed: used, lastSeenAt: fetchedAtMs };
  if (record?.day === day) {
    return { ...record, ...seen, baselineUsed: Math.min(record.baselineUsed, used) };
  }
  let baselineUsed = used;
  const seenDayBeforeThisMonth = record?.lastSeenDay === previousUtcDayKey(fetchedAtMs) && record.lastSeenDay.slice(0, 7) === day.slice(0, 7);
  if (seenDayBeforeThisMonth) {
    baselineUsed = Math.min(record.lastSeenUsed, used);
  } else if (day.endsWith("-01")) {
    baselineUsed = 0;
  }
  return { day, baselineUsed, ...seen };
}
function getSpentToday(record, nowMs) {
  if (record?.day !== utcDayKey(nowMs)) {
    return;
  }
  return Math.max(0, record.lastSeenUsed - record.baselineUsed);
}
var CLOCK_SKEW_TOLERANCE_MS = 60 * 1000;
function advanceAsOf(record, used, fetchedAtMs, nowMs) {
  const latestTrusted = nowMs + CLOCK_SKEW_TOLERANCE_MS;
  const trusted = record !== undefined && record.lastSeenAt <= latestTrusted ? record : undefined;
  return fetchedAtMs > latestTrusted ? trusted : advanceSpendRecord(trusted, used, fetchedAtMs);
}
function isSameRecord(a, b) {
  return a.day === b.day && a.baselineUsed === b.baselineUsed && a.lastSeenDay === b.lastSeenDay && a.lastSeenUsed === b.lastSeenUsed && a.lastSeenAt === b.lastSeenAt;
}
function mergeSpendRecord(merged, record) {
  if (!merged) {
    return record;
  }
  const next = advanceSpendRecord(merged, record.lastSeenUsed, record.lastSeenAt);
  return next.day === record.day ? { ...next, baselineUsed: Math.min(next.baselineUsed, record.baselineUsed) } : next;
}
function adoptFormerRecords(state, accountKey, formerKeys, nowMs) {
  const moved = formerKeys.filter((key) => key !== accountKey && state.spend[key] !== undefined);
  if (moved.length === 0) {
    return state;
  }
  const merged = [accountKey, ...moved].map((key) => state.spend[key]).filter((record) => record !== undefined && record.lastSeenAt <= nowMs + CLOCK_SKEW_TOLERANCE_MS).sort((a, b) => a.lastSeenAt - b.lastSeenAt).reduce((merged, record) => mergeSpendRecord(merged, record), undefined);
  const kept = Object.fromEntries(Object.entries(state.spend).filter(([key]) => !moved.includes(key)));
  return { ...state, spend: merged ? { ...kept, [accountKey]: merged } : kept };
}
function observeExtraUsageSpend(accountKey, used, fetchedAtMs, deps, formerKeys = []) {
  const now = () => deps ? deps.now() : Date.now();
  const result = {};
  const ran = updateDailyState((stored) => {
    const state = adoptFormerRecords(stored, accountKey, formerKeys, now());
    const current = state.spend[accountKey];
    const next = advanceAsOf(current, used, fetchedAtMs, now());
    result.record = next;
    if (state === stored && (current === next || current && next && isSameRecord(current, next))) {
      return null;
    }
    if (next) {
      return { ...state, spend: { ...state.spend, [accountKey]: next } };
    }
    return { ...state, spend: Object.fromEntries(Object.entries(state.spend).filter(([key]) => key !== accountKey)) };
  }, deps);
  if (!ran || !result.record) {
    const stored = adoptFormerRecords(readDailyState(deps), accountKey, formerKeys, now()).spend[accountKey];
    result.record = advanceAsOf(stored, used, fetchedAtMs, now());
  }
  return getSpentToday(result.record, now());
}

// src/utils/usage-prefetch.ts
var BASE_USAGE_WIDGET_TYPES = [
  "session-usage",
  "block-forecast",
  "block-limit-timer",
  "weekly-usage",
  "weekly-limit-timer",
  "fable-weekly-limit-timer",
  "block-timer",
  "reset-timer",
  "weekly-reset-timer",
  "extra-usage-utilization",
  "extra-usage-remaining",
  "extra-usage-used",
  "extra-usage-limit",
  "extra-usage-daily-budget",
  "extra-usage-today",
  "spend-limit-usage",
  "spend-limit-amount"
];
var USAGE_WIDGET_TYPES = new Set([
  ...BASE_USAGE_WIDGET_TYPES,
  ...WEEKLY_MODEL_USAGE_BUCKETS.map((bucket) => bucket.widgetType)
]);
var USAGE_DATA_FIELDS = [
  "sessionUsage",
  "sessionResetAt",
  "weeklyUsage",
  "weeklyResetAt",
  ...WEEKLY_MODEL_USAGE_BUCKETS.flatMap((bucket) => [bucket.usageField, bucket.resetField]),
  "spendLimitUsage",
  "spendLimitUsedUsd",
  "spendLimitLimitUsd",
  "extraUsageEnabled",
  "extraUsageLimit",
  "extraUsageUsed",
  "extraUsageUtilization",
  "extraUsageCurrency"
];
var EMPTY_USAGE_REQUIREMENTS = [];
var USAGE_WIDGET_REQUIREMENTS = {
  "session-usage": [{ field: "sessionUsage" }],
  "block-forecast": [{ field: "sessionUsage", suppressFetchError: true }, { field: "sessionResetAt", suppressFetchError: true }],
  "block-limit-timer": [{ field: "sessionUsage", suppressFetchError: true }, { field: "sessionResetAt", suppressFetchError: true }],
  "weekly-limit-timer": [{ field: "weeklyUsage", suppressFetchError: true }, { field: "weeklyResetAt", suppressFetchError: true }],
  "fable-weekly-limit-timer": [{ field: "fableUsage", suppressFetchError: true }, { field: "fableResetAt", alternatives: ["weeklyResetAt"], suppressFetchError: true }],
  "weekly-usage": [{ field: "weeklyUsage" }],
  ...Object.fromEntries(WEEKLY_MODEL_USAGE_BUCKETS.map((bucket) => [bucket.widgetType, [{ field: bucket.usageField }]])),
  "block-timer": [{ field: "sessionResetAt", suppressFetchError: true }],
  "reset-timer": [{ field: "sessionResetAt", suppressFetchError: true }],
  "weekly-reset-timer": [{ field: "weeklyResetAt", suppressFetchError: true }],
  "extra-usage-utilization": [
    { field: "extraUsageEnabled" },
    { field: "extraUsageUtilization" }
  ],
  "extra-usage-remaining": [
    { field: "extraUsageEnabled" },
    { field: "extraUsageLimit" },
    { field: "extraUsageUsed" }
  ],
  "extra-usage-used": [
    { field: "extraUsageEnabled" },
    { field: "extraUsageUsed" }
  ],
  "extra-usage-limit": [
    { field: "extraUsageEnabled" },
    { field: "extraUsageLimit" }
  ],
  "extra-usage-daily-budget": [
    { field: "extraUsageEnabled" },
    { field: "extraUsageLimit" },
    { field: "extraUsageUsed" }
  ],
  "extra-usage-today": [
    { field: "extraUsageEnabled" },
    { field: "extraUsageUsed" }
  ]
};
var SPEND_TODAY_WIDGET_TYPES = new Set(["extra-usage-today"]);
function needsSpendToday(lines) {
  return lines.some((line) => line.some((item) => SPEND_TODAY_WIDGET_TYPES.has(item.type)));
}
async function withSpendToday(data, lines) {
  if (!needsSpendToday(lines) || data.extraUsageUsed === undefined) {
    return data;
  }
  const accountKey = getUsageAccountKey();
  const fetchedAtMs = getUsageFetchedAtMs();
  if (accountKey === null || fetchedAtMs === undefined) {
    return data;
  }
  const account = await lookUpUsageAccount();
  const spentToday = account ? observeExtraUsageSpend(account.key, data.extraUsageUsed, fetchedAtMs, undefined, account.fingerprints) : observeExtraUsageSpend(accountKey, data.extraUsageUsed, fetchedAtMs);
  return spentToday === undefined ? data : { ...data, extraUsageUsedToday: spentToday };
}
var USAGE_CURSOR_REQUIREMENTS = {
  "session-usage": { field: "sessionResetAt" },
  "weekly-usage": { field: "weeklyResetAt" },
  ...Object.fromEntries(WEEKLY_MODEL_USAGE_BUCKETS.map((bucket) => [bucket.widgetType, { field: bucket.resetField, alternatives: ["weeklyResetAt"] }]))
};
var SESSION_LIMIT_HIDE_REQUIREMENT = { field: "sessionUsage", fromApi: true, suppressFetchError: true };
function readsSessionLimit(item) {
  return item.type === "reset-timer" && isHidden(item, SESSION_UNDER_LIMIT_HIDEABLE_STATE.key) || item.type === "session-usage" && isHidden(item, SESSION_AT_LIMIT_HIDEABLE_STATE.key);
}
var PAYLOAD_USAGE_TRUSTED_MS = 3 * 60 * 1000;
var SAME_WINDOW_MS = 60 * 1000;
var PAYLOAD_USAGE_WINDOWS = [
  { usageField: "sessionUsage", resetField: "sessionResetAt" },
  { usageField: "weeklyUsage", resetField: "weeklyResetAt" },
  ...WEEKLY_MODEL_USAGE_BUCKETS.filter((bucket) => bucket.apiBucketKey).map((bucket) => ({ usageField: bucket.usageField, resetField: bucket.resetField }))
];
function getPayloadUsageFields(rateLimitsData, requirements) {
  return PAYLOAD_USAGE_WINDOWS.map(({ usageField }) => usageField).filter((field) => rateLimitsData?.[field] !== undefined && requirements.some((requirement) => requirement.field === field));
}
function getIdlePayloadUsageTime(data, nowMs) {
  const seenAtMs = getLastResponseAtMs(data?.transcript_path);
  return seenAtMs !== undefined && nowMs - seenAtMs > PAYLOAD_USAGE_TRUSTED_MS ? seenAtMs : null;
}
function parseResetAtMs(value) {
  return typeof value === "string" ? Date.parse(value) : Number.NaN;
}
function refreshIdlePayloadUsage(usageData, rateLimitsData, apiData, payloadSeenAtMs, nowMs) {
  const fetchedAtMs = getUsageFetchedAtMs();
  if (fetchedAtMs === undefined || fetchedAtMs <= payloadSeenAtMs) {
    return;
  }
  for (const { usageField, resetField } of PAYLOAD_USAGE_WINDOWS) {
    const payloadPercent = rateLimitsData[usageField];
    const apiPercent = apiData[usageField];
    if (typeof payloadPercent !== "number" || typeof apiPercent !== "number") {
      continue;
    }
    const payloadResetAtMs = parseResetAtMs(rateLimitsData[resetField]);
    const apiResetAtMs = parseResetAtMs(apiData[resetField]);
    const isSameWindow = Math.abs(payloadResetAtMs - apiResetAtMs) <= SAME_WINDOW_MS;
    const isApiWindowCurrent = Number.isNaN(apiResetAtMs) || apiResetAtMs > nowMs;
    const isPayloadWindowOver = payloadResetAtMs <= nowMs && isApiWindowCurrent;
    if (isSameWindow ? apiPercent >= payloadPercent : isPayloadWindowOver) {
      setUsageField(usageData, usageField, apiPercent);
      setUsageField(usageData, resetField, apiData[resetField]);
      if (usageField === "sessionUsage") {
        usageData.sessionUsageObservedAtMs = fetchedAtMs;
      }
    }
  }
}
function isFromCurrentBlock(apiData) {
  const resetAtMs = apiData.sessionResetAt === undefined ? Number.NaN : Date.parse(apiData.sessionResetAt);
  return Number.isNaN(resetAtMs) || resetAtMs > Date.now();
}
function hasUsageDependentWidgets(lines) {
  return lines.some((line) => line.some((item) => USAGE_WIDGET_TYPES.has(item.type)));
}
function isUsageCursorEnabled(item) {
  return item.metadata?.cursor === "true";
}
function getUsageFieldRequirements(lines) {
  const requirements = [];
  for (const line of lines) {
    for (const item of line) {
      requirements.push(...USAGE_WIDGET_REQUIREMENTS[item.type] ?? EMPTY_USAGE_REQUIREMENTS);
      const cursorRequirement = USAGE_CURSOR_REQUIREMENTS[item.type];
      if (cursorRequirement && isUsageCursorEnabled(item)) {
        requirements.push(cursorRequirement);
      }
      if (readsSessionLimit(item)) {
        requirements.push(SESSION_LIMIT_HIDE_REQUIREMENT);
      }
    }
  }
  return requirements;
}
function hasUsageDataField(data, field) {
  return data?.[field] !== undefined;
}
function isUsageRequirementSatisfied(data, requirement) {
  if (hasUsageDataField(data, requirement.field)) {
    return true;
  }
  return requirement.alternatives?.some((field) => hasUsageDataField(data, field)) ?? false;
}
function getMissingFetchRequirements(data, requirements) {
  const missing = new Set;
  let hasUnsuppressedMissingRequirement = false;
  for (const requirement of requirements) {
    if (requirement.fromApi || !isUsageRequirementSatisfied(data, requirement)) {
      missing.add(requirement.field);
      if (!requirement.suppressFetchError) {
        hasUnsuppressedMissingRequirement = true;
      }
    }
  }
  return {
    fields: Array.from(missing),
    suppressFetchError: missing.size > 0 && !hasUnsuppressedMissingRequirement
  };
}
function hasAnyUsageDataField(data) {
  return USAGE_DATA_FIELDS.some((field) => data?.[field] !== undefined);
}
function pickDefinedUsageFields(data) {
  const picked = {};
  for (const field of USAGE_DATA_FIELDS) {
    const value = data?.[field];
    if (value !== undefined) {
      setUsageField(picked, field, value);
    }
  }
  return picked;
}
function mergeUsageData(rateLimitsData, apiData) {
  return {
    ...pickDefinedUsageFields(apiData),
    ...pickDefinedUsageFields(rateLimitsData),
    ...apiData.error ? { error: apiData.error } : {}
  };
}
function epochSecondsToIsoString(epochSeconds) {
  if (epochSeconds === null || epochSeconds === undefined || !Number.isFinite(epochSeconds)) {
    return;
  }
  return new Date(epochSeconds * 1000).toISOString();
}
function getRateLimitBucketUsage(bucket) {
  return bucket?.used_percentage ?? undefined;
}
function extractUsageDataFromRateLimits(rateLimits) {
  if (!rateLimits) {
    return null;
  }
  const rateLimitBuckets = rateLimits;
  const usageData = {
    sessionUsage: rateLimits.five_hour?.used_percentage ?? undefined,
    sessionResetAt: epochSecondsToIsoString(rateLimits.five_hour?.resets_at),
    weeklyUsage: rateLimits.seven_day?.used_percentage ?? undefined,
    weeklyResetAt: epochSecondsToIsoString(rateLimits.seven_day?.resets_at),
    spendLimitUsage: rateLimits.spend_limit?.used_percentage ?? undefined,
    spendLimitUsedUsd: rateLimits.spend_limit?.used_usd ?? undefined,
    spendLimitLimitUsd: rateLimits.spend_limit?.limit_usd ?? undefined
  };
  for (const bucket of WEEKLY_MODEL_USAGE_BUCKETS) {
    if (!bucket.apiBucketKey) {
      continue;
    }
    const rateLimitBucket = rateLimitBuckets[bucket.apiBucketKey];
    setUsageField(usageData, bucket.usageField, getRateLimitBucketUsage(rateLimitBucket));
    setUsageField(usageData, bucket.resetField, epochSecondsToIsoString(rateLimitBucket?.resets_at));
  }
  return hasAnyUsageDataField(usageData) ? usageData : null;
}
async function prefetchUsageDataIfNeeded(lines, data) {
  if (!hasUsageDependentWidgets(lines)) {
    return null;
  }
  const rateLimitsData = extractUsageDataFromRateLimits(data?.rate_limits);
  const requirements = getUsageFieldRequirements(lines);
  const nowMs = Date.now();
  const payloadUsageFields = getPayloadUsageFields(rateLimitsData, requirements);
  const payloadSeenAtMs = payloadUsageFields.length > 0 ? getIdlePayloadUsageTime(data, nowMs) : null;
  if (payloadSeenAtMs !== null) {
    requirements.push(...payloadUsageFields.map((field) => ({ field, fromApi: true, suppressFetchError: true })));
  }
  const missingRequirements = getMissingFetchRequirements(rateLimitsData, requirements);
  const missingFields = missingRequirements.fields;
  if (missingFields.length === 0) {
    return rateLimitsData;
  }
  const apiData = await fetchUsageData({ requiredFields: missingFields });
  if (apiData.error && missingRequirements.suppressFetchError) {
    return hasAnyUsageDataField(apiData) ? mergeUsageData(rateLimitsData, { ...apiData, error: undefined }) : rateLimitsData;
  }
  const usageData = mergeUsageData(rateLimitsData, apiData);
  if (payloadSeenAtMs !== null && rateLimitsData && !apiData.error) {
    refreshIdlePayloadUsage(usageData, rateLimitsData, apiData, payloadSeenAtMs, nowMs);
  }
  if (requirements.includes(SESSION_LIMIT_HIDE_REQUIREMENT) && apiData.sessionUsage !== undefined && isFromCurrentBlock(apiData) && !isStaleUsageFallback(apiData)) {
    usageData.apiSessionUsage = apiData.sessionUsage;
  }
  return withSpendToday(usageData, lines);
}

// src/utils/windows-code-page.ts
import { execFileSync } from "node:child_process";
function ensureWindowsUtf8CodePage(platform = process.platform) {
  if (platform !== "win32") {
    return;
  }
  try {
    execFileSync(resolveExecutable("chcp.com"), ["65001"], { stdio: "ignore", windowsHide: true });
  } catch {}
}

// src/ccstatusline.ts
var LAUNCH_ARGS = process.argv.slice(2);
function hasSessionDurationInStatusJson(data) {
  const durationMs = data.cost?.total_duration_ms;
  return typeof durationMs === "number" && Number.isFinite(durationMs) && durationMs >= 0;
}
var DISPATCHABLE_HOOK_EVENT_NAMES = new Set(["PreToolUse", "UserPromptSubmit"]);
function isDispatchableHookPayload(data) {
  if (typeof data !== "object" || data === null) {
    return false;
  }
  const { hook_event_name: hookEventName, session_id: sessionId } = data;
  return typeof hookEventName === "string" && DISPATCHABLE_HOOK_EVENT_NAMES.has(hookEventName) && typeof sessionId === "string" && sessionId.length > 0;
}
async function readStdin() {
  if (process.stdin.isTTY) {
    return null;
  }
  const chunks = [];
  try {
    if (typeof Bun !== "undefined") {
      const decoder = new TextDecoder;
      for await (const chunk of Bun.stdin.stream()) {
        chunks.push(decoder.decode(chunk));
      }
    } else {
      process.stdin.setEncoding("utf8");
      for await (const chunk of process.stdin) {
        chunks.push(chunk);
      }
    }
    return chunks.join("");
  } catch {
    return null;
  }
}
async function renderMultipleLines(data, rawData) {
  const settings = await loadSettings();
  const configError = getConfigLoadError();
  source_default.level = settings.colorLevel;
  updateColorMap();
  const lines = settings.lines;
  const hasSessionClock = lines.some((line) => line.some((item) => item.type === "session-clock"));
  const speedWidgetTypes = new Set(["output-speed", "input-speed", "total-speed"]);
  const hasSpeedItems = lines.some((line) => line.some((item) => speedWidgetTypes.has(item.type)));
  const hasCompactionWidget = lines.some((line) => line.some((item) => item.type === "compaction-counter"));
  const hasThinkingEffortWidget = lines.some((line) => line.some((item) => item.type === "thinking-effort"));
  const hasSessionNameWidget = lines.some((line) => line.some((item) => item.type === "session-name"));
  const hasAccountEmailWidget = lines.some((line) => line.some((item) => item.type === "claude-account-email"));
  const needsTranscriptThinkingEffort = hasThinkingEffortWidget && (!data.effort || !("level" in data.effort));
  const requestedSpeedWindows = new Set;
  for (const line of lines) {
    for (const item of line) {
      if (speedWidgetTypes.has(item.type) && isWidgetSpeedWindowEnabled(item)) {
        requestedSpeedWindows.add(getWidgetSpeedWindowSeconds(item));
      }
    }
  }
  const transcriptAnalysisPromise = data.transcript_path ? getTranscriptAnalysis(data.transcript_path, {
    includeSessionDuration: hasSessionClock && !hasSessionDurationInStatusJson(data),
    includeSpeedMetrics: hasSpeedItems,
    includeSubagents: true,
    speedWindowSeconds: Array.from(requestedSpeedWindows),
    includeCompactionStats: hasCompactionWidget,
    includeThinkingEffort: needsTranscriptThinkingEffort,
    includeSessionName: hasSessionNameWidget
  }) : Promise.resolve(null);
  const [transcriptAnalysis, usageData, claudeStatusData, accountEmail] = await Promise.all([
    transcriptAnalysisPromise,
    prefetchUsageDataIfNeeded(lines, data),
    prefetchClaudeStatusIfNeeded(lines),
    hasAccountEmailWidget ? fetchAccountEmail() : Promise.resolve(undefined)
  ]);
  const sessionForecast = computeSessionForecastIfNeeded(lines, usageData, getDefaultSessionUsageHistoryDeps(data, usageData));
  const tokenMetrics = transcriptAnalysis?.tokenMetrics ?? null;
  const sessionDuration = transcriptAnalysis?.sessionDuration ?? null;
  const speedMetrics = transcriptAnalysis?.speedMetricsCollection?.sessionAverage ?? null;
  const windowedSpeedMetrics = transcriptAnalysis?.speedMetricsCollection?.windowed ?? null;
  let skillsMetrics = null;
  if (data.session_id) {
    skillsMetrics = getSkillsMetrics(data.session_id);
  }
  const compactionData = hasCompactionWidget ? transcriptAnalysis?.compactionData ?? ZERO_COMPACTION_STATS : null;
  const context = {
    data,
    rawData,
    tokenMetrics,
    speedMetrics,
    windowedSpeedMetrics,
    usageData,
    sessionForecast,
    claudeStatusData,
    accountEmail,
    sessionDuration,
    transcriptSessionName: hasSessionNameWidget ? transcriptAnalysis?.sessionName ?? null : undefined,
    transcriptThinkingEffort: needsTranscriptThinkingEffort ? transcriptAnalysis?.thinkingEffort ?? null : undefined,
    skillsMetrics,
    compactionData,
    terminalWidth: getTerminalWidth({
      sessionId: data.session_id,
      ttlSeconds: settings.terminalWidthCacheTtlSeconds
    }),
    isPreview: false,
    minimalist: settings.minimalistMode,
    gitCacheTtlSeconds: settings.gitCacheTtlSeconds,
    customCommandCacheTtlSeconds: settings.customCommandCacheTtlSeconds,
    gitReviewNeedsChecks: lines.some((line) => line.some((item) => item.type === "git-ci-status"))
  };
  const preRenderedLines = preRenderAllWidgets(lines, settings, context);
  const preCalculatedMaxWidths = calculateMaxWidthsFromPreRendered(preRenderedLines, settings);
  let globalSeparatorIndex = 0;
  let globalPowerlineThemeIndex = 0;
  let globalPowerlineStartCapIndex = 0;
  let configBadgePrepended = false;
  for (let i = 0;i < lines.length; i++) {
    const lineItems = lines[i];
    if (lineItems && lineItems.length > 0) {
      const preRenderedWidgets = preRenderedLines[i] ?? [];
      const lineContext = {
        ...context,
        lineIndex: i,
        globalSeparatorIndex,
        globalPowerlineThemeIndex,
        globalPowerlineStartCapIndex
      };
      let line = renderStatusLine(lineItems, settings, lineContext, preRenderedWidgets, preCalculatedMaxWidths);
      const strippedLine = getVisibleText(line).trim();
      if (strippedLine.length > 0) {
        if (configError && !configBadgePrepended) {
          line = `${buildConfigWarningBadge(settings.colorLevel)} | ${line}`;
          configBadgePrepended = true;
        }
        let outputLine = replaceSpacesForOutput(sanitizeTerminalText(line));
        outputLine = "\x1B[0m" + outputLine;
        console.log(outputLine);
        globalSeparatorIndex = advanceGlobalSeparatorIndex(globalSeparatorIndex, lineItems, preRenderedWidgets);
        if (settings.powerline.enabled) {
          globalPowerlineStartCapIndex += countPowerlineStartCapSlots(lineItems, preRenderedWidgets);
        }
        if (settings.powerline.enabled && settings.powerline.continueThemeAcrossLines) {
          globalPowerlineThemeIndex = advanceGlobalPowerlineThemeIndex(globalPowerlineThemeIndex, preRenderedWidgets);
        }
      }
    }
  }
  if (configError && !configBadgePrepended) {
    console.log("\x1B[0m" + replaceSpacesForOutput(buildConfigWarningBadge(settings.colorLevel)));
  }
  if (settings.updatemessage?.message && settings.updatemessage.message.trim() !== "" && settings.updatemessage.remaining && settings.updatemessage.remaining > 0) {
    console.log(sanitizeTerminalText(settings.updatemessage.message));
    const newRemaining = settings.updatemessage.remaining - 1;
    if (newRemaining <= 0) {
      const { updatemessage, ...newSettings } = settings;
      await saveSettings(newSettings);
    } else {
      await saveSettings({
        ...settings,
        updatemessage: {
          ...settings.updatemessage,
          remaining: newRemaining
        }
      });
    }
  }
}
function parseConfigArg() {
  const idx = process.argv.indexOf("--config");
  if (idx === -1)
    return;
  const configPath = process.argv[idx + 1];
  if (!configPath || configPath.startsWith("--")) {
    console.error("--config requires a file path argument");
    process.exit(1);
  }
  process.argv.splice(idx, 2);
  return configPath;
}
async function handleHook() {
  const input = await readStdin();
  handleHookInput(input);
}
function handleGitReviewRefresh() {
  const flagIndex = process.argv.indexOf(GIT_REVIEW_REFRESH_FLAG);
  if (flagIndex === -1) {
    return false;
  }
  const cwd = process.argv[flagIndex + 1];
  const mode = process.argv[flagIndex + 2];
  const lockPath = process.argv[flagIndex + 3];
  if (!cwd || mode !== "metadata" && mode !== "checks" || !lockPath) {
    return true;
  }
  refreshGitReviewCacheFromCli(cwd, { includeChecks: mode === "checks" }, lockPath);
  return true;
}
async function main() {
  if (handleGitReviewRefresh()) {
    return;
  }
  if (process.argv.includes("--version")) {
    console.log(getPackageVersion());
    process.exit(0);
  }
  initConfigPath(parseConfigArg());
  if (process.argv.includes("--hook")) {
    await handleHook();
    return;
  }
  if (!process.stdin.isTTY) {
    ensureWindowsUtf8CodePage();
    const input = await readStdin();
    if (input && input.trim() !== "") {
      try {
        const parsed = JSON.parse(input);
        if (isDispatchableHookPayload(parsed)) {
          handleHookInput(input);
          return;
        }
        const rawData = parsed;
        const result = StatusJSONSchema.safeParse(rawData);
        if (!result.success) {
          console.error("Invalid status JSON format:", result.error.message);
          process.exit(1);
        }
        await renderMultipleLines(result.data, rawData);
      } catch (error) {
        console.error("Error parsing JSON:", error);
        process.exit(1);
      }
    } else {
      console.error("No input received");
      process.exit(1);
    }
  } else {
    if (process.env.CCSTATUSLINE_DEV_RELOAD === "1") {
      const { getDevReloadMode, superviseDevReload } = await import("./dev-reload-j65phqxj.js");
      if (getDevReloadMode(process.env) === "supervisor") {
        process.exit(await superviseDevReload(LAUNCH_ARGS));
      }
    }
    const settings = await loadSettings();
    if (settings.updatemessage) {
      const { updatemessage, ...newSettings } = settings;
      await saveSettings(newSettings);
    }
    const { runTUI } = await import("./index-2w109bj4.js");
    runTUI();
  }
}
main();
