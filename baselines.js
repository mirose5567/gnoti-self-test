/* ════════════════════════════════════════════════════
   BASELINES — measurement baselines collected during onboarding, for the
   categories the person's goal weighting says matter most.

   Every function here is pure: string/number parsing, shape validation,
   and category-priority selection, with no DOM access. This is what makes
   it testable via `node --test` independent of the onboarding UI in
   app.js, which just calls into this module.

   Design contract:
   - All baseline fields are optional. Nothing here blocks onboarding.
   - Blank, unparseable, or never-asked fields are stored as explicit
     null — never 0, never omitted, never guessed from free text. A
     category's `asked: false` distinguishes "we didn't ask" from
     "we asked and they didn't know" (also nulls, but a different kind of
     unknown worth keeping visible).
   - Nothing here calls the AI. Baseline values only ever come from
     structured form input, never inferred from onboarding's free-text
     answers (q1/q2/q3) or any other prose.

   Not wired into index.html/app.js's daily logging or coaching prompt —
   this only feeds onboarding storage for now.
   ════════════════════════════════════════════════════ */
(function (global) {

  const CATEGORY_KEYS = ['composition', 'performance', 'capacity', 'wellbeing'];

  // A category is "high priority" (worth a baseline follow-up) if its
  // weight clearly exceeds an even four-way split (25%). If goal
  // inference fails and falls back to an even 25/25/25/25 split (see
  // app.js startInference's catch branch), nothing clears this bar —
  // in that case we still ask about the single highest-weighted category
  // so onboarding always establishes at least one baseline.
  const HIGH_PRIORITY_THRESHOLD = 30;

  function getHighPriorityCategories(weights) {
    if (!weights) return [];
    const sorted = CATEGORY_KEYS.map(k => [k, typeof weights[k] === 'number' ? weights[k] : 0])
      .sort((a, b) => b[1] - a[1]);
    let selected = sorted.filter(([, w]) => w >= HIGH_PRIORITY_THRESHOLD).map(([k]) => k);
    if (selected.length === 0 && sorted.length > 0) selected = [sorted[0][0]];
    return selected;
  }

  const CADENCE_OPTIONS = ['Weekly', 'Biweekly', 'Monthly', 'Quarterly'];
  const DIRECTION_OPTIONS = ['higher_is_better', 'lower_is_better'];

  function isValidCadence(v) { return v === null || v === undefined || CADENCE_OPTIONS.includes(v); }
  function isValidDirection(v) { return v === null || v === undefined || DIRECTION_OPTIONS.includes(v); }

  // Parses free-form onboarding input into a number, or null if blank/
  // unparseable. Deliberately lightweight — no unit extraction beyond
  // what parseFloat gives for free ("182 lbs" -> 182) — this is meant to
  // stay a light onboarding step, not a rigorous input parser.
  function parseOptionalNumber(input) {
    if (input === null || input === undefined) return null;
    const trimmed = String(input).trim();
    if (trimmed === '') return null;
    const n = parseFloat(trimmed);
    return Number.isNaN(n) ? null : n;
  }

  function parseOptionalText(input) {
    if (input === null || input === undefined) return null;
    const trimmed = String(input).trim();
    return trimmed === '' ? null : trimmed;
  }

  // The full baseline shape for all four categories, always present
  // regardless of what was asked — `asked: false` categories keep their
  // fields null forever unless a later onboarding pass asks them.
  function emptyBaselines(highPriorityCategories) {
    const asked = new Set(highPriorityCategories || []);
    return {
      composition: { asked: asked.has('composition'), bodyWeight: null, waistMeasurement: null, measurementCadence: null },
      performance: { asked: asked.has('performance'), targetName: null, metricName: null, unit: null, direction: null, baselineValue: null, targetValue: null, retestCadence: null },
      capacity: { asked: asked.has('capacity'), currentWeeklySessions: null, currentWeeklyMinutes: null, desiredWeeklyCapacity: null },
      wellbeing: { asked: asked.has('wellbeing'), desiredFeltState: null, warningSigns: null, protectAgainst: null },
    };
  }

  function parseCompositionBaseline(raw) {
    return {
      asked: true,
      bodyWeight: parseOptionalNumber(raw.bodyWeight),
      waistMeasurement: parseOptionalNumber(raw.waistMeasurement),
      measurementCadence: isValidCadence(raw.measurementCadence) ? (raw.measurementCadence || null) : null,
    };
  }

  function parsePerformanceBaseline(raw) {
    return {
      asked: true,
      targetName: parseOptionalText(raw.targetName),
      metricName: parseOptionalText(raw.metricName),
      unit: parseOptionalText(raw.unit),
      direction: isValidDirection(raw.direction) ? (raw.direction || null) : null,
      baselineValue: parseOptionalNumber(raw.baselineValue),
      targetValue: parseOptionalNumber(raw.targetValue),
      retestCadence: isValidCadence(raw.retestCadence) ? (raw.retestCadence || null) : null,
    };
  }

  function parseCapacityBaseline(raw) {
    return {
      asked: true,
      currentWeeklySessions: parseOptionalNumber(raw.currentWeeklySessions),
      currentWeeklyMinutes: parseOptionalNumber(raw.currentWeeklyMinutes),
      desiredWeeklyCapacity: parseOptionalNumber(raw.desiredWeeklyCapacity),
    };
  }

  function parseWellbeingBaseline(raw) {
    return {
      asked: true,
      desiredFeltState: parseOptionalText(raw.desiredFeltState),
      warningSigns: parseOptionalText(raw.warningSigns),
      protectAgainst: parseOptionalText(raw.protectAgainst),
    };
  }

  const PARSERS = {
    composition: parseCompositionBaseline,
    performance: parsePerformanceBaseline,
    capacity: parseCapacityBaseline,
    wellbeing: parseWellbeingBaseline,
  };

  function parseBaselineForCategory(category, raw) {
    const parser = PARSERS[category];
    if (!parser) throw new Error(`Unknown baseline category "${category}"`);
    return parser(raw || {});
  }

  // Shape/type validation for a stored baselines object — a sanity check
  // for storage integrity, not an onboarding gate (every field stays
  // optional; this never blocks the user, it just flags malformed data).
  function validateBaselines(baselines) {
    const errors = [];
    if (!baselines || typeof baselines !== 'object' || Array.isArray(baselines)) {
      return { valid: false, errors: ['baselines must be an object'] };
    }
    for (const category of CATEGORY_KEYS) {
      const b = baselines[category];
      if (!b || typeof b !== 'object') { errors.push(`${category} baseline is missing or not an object`); continue; }
      if (typeof b.asked !== 'boolean') errors.push(`${category}.asked must be a boolean`);
    }
    const numberOrNull = (v) => v === null || typeof v === 'number';

    const c = baselines.composition;
    if (c && typeof c === 'object') {
      if (!numberOrNull(c.bodyWeight)) errors.push('composition.bodyWeight must be a number or null');
      if (!numberOrNull(c.waistMeasurement)) errors.push('composition.waistMeasurement must be a number or null');
      if (!isValidCadence(c.measurementCadence)) errors.push('composition.measurementCadence must be a known cadence or null');
    }
    const p = baselines.performance;
    if (p && typeof p === 'object') {
      if (!numberOrNull(p.baselineValue)) errors.push('performance.baselineValue must be a number or null');
      if (!numberOrNull(p.targetValue)) errors.push('performance.targetValue must be a number or null');
      if (!isValidDirection(p.direction)) errors.push('performance.direction must be "higher_is_better", "lower_is_better", or null');
      if (!isValidCadence(p.retestCadence)) errors.push('performance.retestCadence must be a known cadence or null');
    }
    const cap = baselines.capacity;
    if (cap && typeof cap === 'object') {
      ['currentWeeklySessions', 'currentWeeklyMinutes', 'desiredWeeklyCapacity'].forEach(k => {
        if (!numberOrNull(cap[k])) errors.push(`capacity.${k} must be a number or null`);
      });
    }
    const w = baselines.wellbeing;
    if (w && typeof w === 'object') {
      ['desiredFeltState', 'warningSigns', 'protectAgainst'].forEach(k => {
        if (w[k] !== null && typeof w[k] !== 'string') errors.push(`wellbeing.${k} must be a string or null`);
      });
    }
    return { valid: errors.length === 0, errors };
  }

  const api = {
    CATEGORY_KEYS,
    HIGH_PRIORITY_THRESHOLD,
    CADENCE_OPTIONS,
    DIRECTION_OPTIONS,
    getHighPriorityCategories,
    emptyBaselines,
    parseBaselineForCategory,
    validateBaselines,
    parseOptionalNumber,
    parseOptionalText,
  };
  global.Baselines = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
