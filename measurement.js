/* ════════════════════════════════════════════════════
   MEASUREMENT STATE — deterministic derived state from logs.

   Every function here is pure: given the same (G, asOfDate, schedule,
   categoryFieldMap) it returns the same output. No Date.now(), no
   Math.random(), no network calls, and no inspection of free-text
   observation *content* — only its presence is ever checked. Trajectory,
   improvement, burnout, and cause are never inferred here; only counts,
   rates, and mechanical comparisons of already-logged numbers.

   This module is intentionally decoupled from app.js — it does not read
   app.js's SCHEDULE/CATEGORY_FIELDS globals, so it can be loaded and
   tested (via Node's `node --test`) without the DOM or the app present.
   The DEFAULT_* constants below mirror the real app's current values;
   an eventual app.js integration would pass the live SCHEDULE/
   CATEGORY_FIELDS in explicitly via options instead of relying on them.

   Not wired into index.html/app.js — this file has no effect on app
   behavior until something explicitly loads and calls it.
   ════════════════════════════════════════════════════ */
(function (global) {

  const VERSION = 1;

  // Mirrors app.js SCHEDULE.week[*].type (app.js:4-16).
  const DEFAULT_SCHEDULE_TYPES = { Mon: 'hyrox', Tue: 'combat', Wed: 'rest', Thu: 'strength', Fri: 'combat', Sat: 'active', Sun: 'rest' };

  // Mirrors app.js CATEGORY_FIELDS (app.js:28-33). 'compliance' and the two
  // delta scores are canonical fields normalized separately below, but are
  // also counted here toward their category's fill rate.
  const DEFAULT_CATEGORY_FIELD_MAP = {
    composition: ['weight', 'food'],
    performance: ['compliance', 'output'],
    capacity: ['deltaIn', 'deltaOut', 'load'],
    wellbeing: ['sleep', 'energy', 'pain'],
  };

  const CATEGORY_KEYS = ['composition', 'performance', 'capacity', 'wellbeing'];

  // Mirrors app.js SCHEDULE.week[*].categoryWeights (app.js:4-16) — how much
  // each plan item's session type is actually about each category, 0-1,
  // independent of what the person says matters to them (that's
  // G.weighting, handled separately by computeCategorySupport below). A
  // plan item may specify none, some, or all four categories; days with no
  // entry for a category (like Rest here) are unknown, never zero.
  const DEFAULT_PLAN_CATEGORY_WEIGHTS = {
    Mon: { composition: 0.3, performance: 0.6, capacity: 0.8, wellbeing: 0.2 },
    Tue: { composition: 0.3, performance: 0.6, capacity: 0.5, wellbeing: 0.3 },
    Thu: { composition: 0.4, performance: 0.7, capacity: 0.2, wellbeing: 0.2 },
    Fri: { composition: 0.2, performance: 0.5, capacity: 0.4, wellbeing: 0.4 },
    Sat: { composition: 0.1, performance: 0.1, capacity: 0.3, wellbeing: 0.6 },
    // Wed/Sun (Rest) intentionally omitted — category_weights are optional
    // per plan item, and rest days are the common real case of "unset."
  };

  const WINDOWS = [7, 30, null]; // null = all-time

  const THRESHOLDS = {
    missingRecentLogsDays: 3,
    highMissedRate: 0.4,
    lowCompleteness: 0.4,
    trendMinSample: 4,
    trendEpsilon: 0.4,
  };

  function dayKeyFromDate(dateStr) {
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return days[new Date(dateStr + 'T00:00:00').getDay()];
  }

  function daysBetween(fromStr, toStr) {
    const from = new Date(fromStr + 'T00:00:00').getTime();
    const to = new Date(toStr + 'T00:00:00').getTime();
    return Math.round((to - from) / 86400000);
  }

  function addDays(dateStr, n) {
    const d = new Date(dateStr + 'T00:00:00');
    d.setDate(d.getDate() + n);
    return d.toISOString().slice(0, 10);
  }

  function isNonEmpty(v) {
    if (v === null || v === undefined) return false;
    if (typeof v === 'string') return v.trim().length > 0;
    if (typeof v === 'number') return !Number.isNaN(v);
    return true;
  }

  // A plan item's category_weights are optional and, when present, each
  // value must be a number in [0, 1]. No sum constraint — unlike the
  // person's goal weighting (percentages summing to 100), there is no
  // existing precedent requiring these to sum to anything in particular.
  // undefined/null (not specified at all) is valid; a malformed object is
  // rejected wholesale rather than partially applied.
  function validatePlanCategoryWeights(weights) {
    if (weights === undefined || weights === null) return { valid: true, errors: [] };
    if (typeof weights !== 'object' || Array.isArray(weights)) {
      return { valid: false, errors: ['category_weights must be an object, or omitted entirely'] };
    }
    const errors = [];
    for (const key of Object.keys(weights)) {
      if (!CATEGORY_KEYS.includes(key)) { errors.push(`unknown category "${key}"`); continue; }
      const v = weights[key];
      if (typeof v !== 'number' || Number.isNaN(v) || v < 0 || v > 1) {
        errors.push(`${key} must be a number between 0 and 1, got ${JSON.stringify(v)}`);
      }
    }
    return { valid: errors.length === 0, errors };
  }

  // Adapts current storage keys (fields.deltaIn/deltaOut/compliance) into
  // the canonical shape, without renaming anything in actual storage.
  function normalizeLog(log) {
    const fields = log.fields || {};
    return {
      date: log.date,
      day: log.day || dayKeyFromDate(log.date),
      type: log.type,
      planItemId: log.planItemId || null,
      compliance: fields.compliance || null,
      beforeScore: typeof fields.deltaIn === 'number' ? fields.deltaIn : null,
      afterScore: typeof fields.deltaOut === 'number' ? fields.deltaOut : null,
      hasObservation: isNonEmpty(log.observation),
      categoryWeights: log.categoryWeights || null,
      fields,
      timestamp: log.timestamp || null,
    };
  }

  // Walks every calendar day from the earliest known reference point
  // (profile.createdAt, or the earliest log date if createdAt is missing)
  // through asOfDate, and classifies each expected (non-rest) training
  // day as logged/not, with its compliance value if logged. Shared
  // foundation for adherence, streaks, and gaps.
  function getExpectedTrainingDays(normalizedLogs, profile, asOfDate, scheduleTypes) {
    const candidateStarts = [];
    if (profile && profile.createdAt) candidateStarts.push(profile.createdAt.slice(0, 10));
    normalizedLogs.forEach(l => candidateStarts.push(l.date));
    if (candidateStarts.length === 0) return [];
    const start = candidateStarts.reduce((a, b) => (a < b ? a : b));

    const logsByDate = new Map(normalizedLogs.map(l => [l.date, l]));
    const result = [];
    let cursor = start;
    while (cursor <= asOfDate) {
      const dayKey = dayKeyFromDate(cursor);
      const type = scheduleTypes[dayKey];
      if (type && type !== 'rest') {
        const log = logsByDate.get(cursor) || null;
        result.push({ date: cursor, day: dayKey, compliance: log ? log.compliance : null, logged: !!log });
      }
      cursor = addDays(cursor, 1);
    }
    return result;
  }

  function filterWindow(dated, windowDays, asOfDate) {
    if (windowDays === null) return dated;
    const cutoff = addDays(asOfDate, -windowDays + 1);
    return dated.filter(d => d.date >= cutoff && d.date <= asOfDate);
  }

  function computeDataQuality(normalizedLogs) {
    const total = normalizedLogs.length;
    const count = pred => normalizedLogs.filter(pred).length;
    const logsWithCompliance = count(l => !!l.compliance);
    const logsWithBeforeAfter = count(l => l.beforeScore !== null && l.afterScore !== null);
    const logsWithObservation = count(l => l.hasObservation);
    const logsWithCategoryWeights = count(l => !!l.categoryWeights);
    const completeness = total === 0 ? 0 : (
      (logsWithCompliance / total + logsWithBeforeAfter / total + logsWithObservation / total + logsWithCategoryWeights / total) / 4
    );
    return { totalLogs: total, logsWithCompliance, logsWithBeforeAfter, logsWithObservation, logsWithCategoryWeights, completeness };
  }

  function computeLatestEvent(normalizedLogs, asOfDate) {
    if (normalizedLogs.length === 0) {
      return { date: null, day: null, type: null, compliance: null, beforeScore: null, afterScore: null, hasObservation: false, daysAgo: null };
    }
    const latest = normalizedLogs.reduce((a, b) => (a.date > b.date ? a : b));
    return {
      date: latest.date, day: latest.day, type: latest.type, compliance: latest.compliance,
      beforeScore: latest.beforeScore, afterScore: latest.afterScore, hasObservation: latest.hasObservation,
      daysAgo: daysBetween(latest.date, asOfDate),
    };
  }

  function computeAdherenceForWindow(expectedDays, windowDays, asOfDate) {
    const inWindow = filterWindow(expectedDays, windowDays, asOfDate);
    const fullCount = inWindow.filter(d => d.compliance === 'Full').length;
    const partialCount = inWindow.filter(d => d.compliance === 'Partial').length;
    const missedCount = inWindow.filter(d => d.compliance === 'Missed').length;
    const restTakenCount = inWindow.filter(d => d.compliance === 'Rest taken').length;
    const loggedTrainingDays = inWindow.filter(d => d.logged).length;
    const noLogCount = inWindow.length - loggedTrainingDays;
    return {
      windowDays, expectedTrainingDays: inWindow.length, loggedTrainingDays,
      fullCount, partialCount, missedCount, restTakenCount, noLogCount,
      adherenceRate: inWindow.length === 0 ? null : fullCount / inWindow.length,
    };
  }

  function computeStreaksGaps(expectedDays, normalizedLogs, asOfDate) {
    // Streaks are measured over expected (non-rest) training days only.
    const sorted = [...expectedDays].sort((a, b) => (a.date < b.date ? -1 : 1));
    let longestStreak = 0, running = 0;
    for (const d of sorted) {
      if (d.compliance === 'Full' || d.compliance === 'Partial') { running++; longestStreak = Math.max(longestStreak, running); }
      else running = 0;
    }
    let currentStreak = 0;
    for (let i = sorted.length - 1; i >= 0; i--) {
      const d = sorted[i];
      if (d.compliance === 'Full' || d.compliance === 'Partial') currentStreak++;
      else break;
    }

    // Gaps are measured over any log (including rest days), by calendar date.
    const logDates = [...new Set(normalizedLogs.map(l => l.date))].sort();
    let longestGapDays = 0;
    for (let i = 1; i < logDates.length; i++) longestGapDays = Math.max(longestGapDays, daysBetween(logDates[i - 1], logDates[i]));
    const currentGapDays = logDates.length === 0 ? null : daysBetween(logDates[logDates.length - 1], asOfDate);
    if (currentGapDays !== null) longestGapDays = Math.max(longestGapDays, currentGapDays);

    return { currentStreak, longestStreak, currentGapDays, longestGapDays };
  }

  function computeDeltaTrendForWindow(normalizedLogs, windowDays, asOfDate) {
    const eligible = filterWindow(normalizedLogs, windowDays, asOfDate).filter(l => l.beforeScore !== null && l.afterScore !== null);
    const sorted = [...eligible].sort((a, b) => (a.date < b.date ? -1 : 1));
    const n = sorted.length;
    const meanDelta = arr => arr.length === 0 ? null : arr.reduce((s, l) => s + (l.afterScore - l.beforeScore), 0) / arr.length;
    const meanBefore = n === 0 ? null : sorted.reduce((s, l) => s + l.beforeScore, 0) / n;
    const meanAfter = n === 0 ? null : sorted.reduce((s, l) => s + l.afterScore, 0) / n;

    let direction = 'insufficient_data';
    if (n >= THRESHOLDS.trendMinSample) {
      const mid = Math.floor(n / 2);
      const olderMean = meanDelta(sorted.slice(0, mid));
      const recentMean = meanDelta(sorted.slice(mid));
      const diff = recentMean - olderMean;
      direction = diff > THRESHOLDS.trendEpsilon ? 'improving' : diff < -THRESHOLDS.trendEpsilon ? 'declining' : 'flat';
    }
    return { windowDays, sampleSize: n, meanBefore, meanAfter, meanDelta: meanDelta(sorted), direction };
  }

  function computeResponseRatesForWindow(normalizedLogs, windowDays, asOfDate) {
    const eligible = filterWindow(normalizedLogs, windowDays, asOfDate).filter(l => l.beforeScore !== null && l.afterScore !== null);
    const n = eligible.length;
    if (n === 0) return { windowDays, sampleSize: 0, positiveRate: null, negativeRate: null, neutralRate: null };
    const positive = eligible.filter(l => l.afterScore > l.beforeScore).length;
    const negative = eligible.filter(l => l.afterScore < l.beforeScore).length;
    const neutral = n - positive - negative;
    return { windowDays, sampleSize: n, positiveRate: positive / n, negativeRate: negative / n, neutralRate: neutral / n };
  }

  // Mechanical coverage only — how often each category's fields actually
  // got filled in, weighted by how much the person said that category
  // matters. Never an inference about body composition, performance, or
  // capacity outcomes.
  function computeCategorySupport(normalizedLogs, weighting, categoryFieldMap) {
    if (!weighting || !weighting.weights) return null;
    const total = normalizedLogs.length;
    return Object.keys(weighting.weights).map(category => {
      const fieldIds = categoryFieldMap[category] || [];
      const fillCount = total === 0 ? 0 : normalizedLogs.filter(l => fieldIds.some(id => isNonEmpty(l.fields[id]))).length;
      const fieldFillRate = total === 0 ? 0 : fillCount / total;
      const weight = weighting.weights[category];
      return { category, weight, fieldFillRate, weightedSupportScore: fieldFillRate * (weight / 100) };
    });
  }

  // Category-weighted measurement from what was actually scheduled/
  // attempted, independent of the field-fill-rate based
  // computeCategorySupport above. A log's plan item is looked up by day
  // (always derivable, even for logs predating planItemId — see
  // normalizeLog) against the *current* schedule, since plan items are a
  // fixed weekly template with no per-log history to preserve. Missing or
  // invalid metadata yields meanWeight: null (unknown), never 0 — a 0
  // would falsely claim "definitely not relevant."
  function computePlanCategorySupport(normalizedLogs, planCategoryWeightsMap) {
    const total = normalizedLogs.length;
    const acc = CATEGORY_KEYS.map(category => ({ category, knownLogCount: 0, sum: 0 }));
    let logsWithAnyKnownWeight = 0;
    for (const log of normalizedLogs) {
      const itemWeights = planCategoryWeightsMap ? planCategoryWeightsMap[log.day] : undefined;
      const validated = validatePlanCategoryWeights(itemWeights);
      if (!validated.valid || !itemWeights) continue;
      let anyKnown = false;
      for (const entry of acc) {
        const w = itemWeights[entry.category];
        if (typeof w === 'number') { entry.knownLogCount++; entry.sum += w; anyKnown = true; }
      }
      if (anyKnown) logsWithAnyKnownWeight++;
    }
    const perCategory = acc.map(({ category, knownLogCount, sum }) => ({
      category, knownLogCount, totalLogCount: total, meanWeight: knownLogCount === 0 ? null : sum / knownLogCount,
    }));
    return { perCategory, logsWithAnyKnownWeight };
  }

  function sampleSizeConfidence(n) {
    if (n === 0) return 'none';
    if (n < 5) return 'low';
    if (n < 15) return 'medium';
    return 'high';
  }

  function computeConfidence(dataQuality, allTimeAdherence, allTimeDeltaTrend, hasWeighting, planLogsWithAnyKnownWeight) {
    return {
      overall: sampleSizeConfidence(dataQuality.totalLogs),
      adherence: sampleSizeConfidence(allTimeAdherence.loggedTrainingDays),
      deltaTrend: sampleSizeConfidence(allTimeDeltaTrend.sampleSize),
      categorySupport: !hasWeighting ? 'none' : sampleSizeConfidence(dataQuality.logsWithCategoryWeights),
      planCategorySupport: sampleSizeConfidence(planLogsWithAnyKnownWeight),
    };
  }

  function computeFlags(dataQuality, streaksGaps, allTimeAdherence, allTimeDeltaTrend, hasWeighting, planSupport) {
    const flags = [];
    if (dataQuality.totalLogs === 0) { flags.push('no_logs_yet'); return flags; }
    if (streaksGaps.currentGapDays !== null && streaksGaps.currentGapDays > THRESHOLDS.missingRecentLogsDays) flags.push('missing_recent_logs');
    if (allTimeDeltaTrend.direction === 'declining') flags.push('declining_delta_trend');
    // "Missed" here means didn't complete an expected training day, whether
    // explicitly logged as Missed or simply never logged at all — both are
    // non-adherence from a measurement standpoint.
    const nonCompletionCount = allTimeAdherence.missedCount + allTimeAdherence.noLogCount;
    if (allTimeAdherence.expectedTrainingDays >= 3 && (nonCompletionCount / allTimeAdherence.expectedTrainingDays) > THRESHOLDS.highMissedRate) flags.push('high_missed_rate');
    if (dataQuality.completeness < THRESHOLDS.lowCompleteness) flags.push('low_data_quality');
    if (hasWeighting && dataQuality.logsWithCategoryWeights === 0) flags.push('no_category_weight_data');
    if (planSupport.logsWithAnyKnownWeight === 0) flags.push('no_plan_category_weight_data');
    return flags;
  }

  function pct(x) { return (x === null || x === undefined) ? 'n/a' : `${Math.round(x * 100)}%`; }

  // Formats a MeasurementState into the exact text block the coaching
  // prompt embeds. Kept here (not in app.js) so the wording that enforces
  // "narrate the computed state, don't re-derive it" and "no outcome claim
  // when outcome confidence is none" is a pure, testable function rather
  // than an inline template string.
  function formatComputedStateForPrompt(state) {
    const adherence7 = state.globalAdherence.find(a => a.windowDays === 7);
    const adherence30 = state.globalAdherence.find(a => a.windowDays === 30);
    const adherenceAll = state.globalAdherence.find(a => a.windowDays === null);
    const deltaAll = state.deltaTrends.find(d => d.windowDays === null);
    const responseAll = state.responseRates.find(r => r.windowDays === null);
    const noOutcomeData = state.confidence.deltaTrend === 'none';

    return [
      'COMPUTED STATE (deterministic, computed from logged history — this is ground truth; narrate it, do not recompute or second-guess it from the raw history below):',
      `- Process evidence (adherence/consistency): 7-day ${pct(adherence7.adherenceRate)}, 30-day ${pct(adherence30.adherenceRate)}, all-time ${pct(adherenceAll.adherenceRate)} (${adherenceAll.fullCount}/${adherenceAll.expectedTrainingDays} full sessions). Current streak: ${state.streaksGaps.currentStreak}. Days since last log: ${state.streaksGaps.currentGapDays === null ? 'n/a' : state.streaksGaps.currentGapDays}.`,
      `- Outcome evidence (before/after self-ratings): ${deltaAll.sampleSize} logged pairs, mean shift ${deltaAll.meanDelta === null ? 'n/a' : deltaAll.meanDelta.toFixed(2)}, trend "${deltaAll.direction}", positive response rate ${pct(responseAll.positiveRate)}, negative response rate ${pct(responseAll.negativeRate)}. Outcome confidence: ${state.confidence.deltaTrend}${noOutcomeData ? ' — there is no before/after data yet, so no outcome claim of any kind is supported' : ''}.`,
      `- Subjective response: ${state.dataQuality.logsWithObservation}/${state.dataQuality.totalLogs} logs include a personal observation. These are their own words — report them as their own words, never as a diagnosis or an inferred cause.`,
      `- Confidence: overall ${state.confidence.overall}, process ${state.confidence.adherence}, outcome ${state.confidence.deltaTrend}, category-support ${state.confidence.categorySupport}.`,
      `- Unknowns/flags: ${state.flags.length ? state.flags.join(', ') : 'none'}.`,
    ].join('\n');
  }

  function diffMeasurementState(previous, current) {
    if (!previous) {
      return { hasPrevious: false, adherenceRateChange: null, currentStreakChange: null, newFlags: [...current.flags], clearedFlags: [] };
    }
    const prevAllTime = previous.globalAdherence.find(w => w.windowDays === null);
    const currAllTime = current.globalAdherence.find(w => w.windowDays === null);
    const adherenceRateChange = (prevAllTime && currAllTime && prevAllTime.adherenceRate !== null && currAllTime.adherenceRate !== null)
      ? currAllTime.adherenceRate - prevAllTime.adherenceRate : null;
    const currentStreakChange = current.streaksGaps.currentStreak - previous.streaksGaps.currentStreak;
    const prevFlags = new Set(previous.flags);
    const currFlags = new Set(current.flags);
    const newFlags = current.flags.filter(f => !prevFlags.has(f));
    const clearedFlags = previous.flags.filter(f => !currFlags.has(f));
    return { hasPrevious: true, adherenceRateChange, currentStreakChange, newFlags, clearedFlags };
  }

  function computeMeasurementState(G, options) {
    options = options || {};
    const asOfDate = options.asOfDate;
    if (!asOfDate) throw new Error('computeMeasurementState requires options.asOfDate');
    const scheduleTypes = options.schedule || DEFAULT_SCHEDULE_TYPES;
    const categoryFieldMap = options.categoryFieldMap || DEFAULT_CATEGORY_FIELD_MAP;
    const planCategoryWeightsMap = options.planCategoryWeights || DEFAULT_PLAN_CATEGORY_WEIGHTS;
    const previous = options.previousState || (G && G.measurementState) || null;

    // Logs dated after asOfDate are excluded so a state computed "as of" a
    // past date never sees the future — required for changeSincePrevious
    // to compare two honest snapshots rather than two views of the same data.
    const eligibleLogs = ((G && G.logs) || []).map(normalizeLog).filter(l => l.date <= asOfDate);
    const dataQuality = computeDataQuality(eligibleLogs);
    const latestEvent = computeLatestEvent(eligibleLogs, asOfDate);
    const expectedDays = getExpectedTrainingDays(eligibleLogs, G && G.profile, asOfDate, scheduleTypes);

    const globalAdherence = WINDOWS.map(w => computeAdherenceForWindow(expectedDays, w, asOfDate));
    const deltaTrends = WINDOWS.map(w => computeDeltaTrendForWindow(eligibleLogs, w, asOfDate));
    const responseRates = WINDOWS.map(w => computeResponseRatesForWindow(eligibleLogs, w, asOfDate));
    const streaksGaps = computeStreaksGaps(expectedDays, eligibleLogs, asOfDate);
    const hasWeighting = !!(G && G.weighting && G.weighting.weights);
    const categorySupport = computeCategorySupport(eligibleLogs, G && G.weighting, categoryFieldMap);
    const planSupport = computePlanCategorySupport(eligibleLogs, planCategoryWeightsMap);

    const allTimeAdherence = globalAdherence.find(w => w.windowDays === null);
    const allTimeDeltaTrend = deltaTrends.find(w => w.windowDays === null);
    const confidence = computeConfidence(dataQuality, allTimeAdherence, allTimeDeltaTrend, hasWeighting, planSupport.logsWithAnyKnownWeight);
    const flags = computeFlags(dataQuality, streaksGaps, allTimeAdherence, allTimeDeltaTrend, hasWeighting, planSupport);

    const state = {
      version: VERSION, computedAt: asOfDate, dataQuality, latestEvent, globalAdherence,
      deltaTrends, responseRates, streaksGaps, categorySupport, planCategorySupport: planSupport.perCategory,
      confidence, flags,
    };
    state.changeSincePrevious = diffMeasurementState(previous, state);
    return state;
  }

  const api = {
    computeMeasurementState,
    formatComputedStateForPrompt,
    validatePlanCategoryWeights,
    computePlanCategorySupport,
    normalizeLog,
    getExpectedTrainingDays,
    DEFAULT_SCHEDULE_TYPES,
    DEFAULT_CATEGORY_FIELD_MAP,
    DEFAULT_PLAN_CATEGORY_WEIGHTS,
    CATEGORY_KEYS,
  };
  global.Measurement = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
