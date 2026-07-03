/* ════════════════════════════════════════════════════
   MEASUREMENT STATE — synthetic fixtures for tests and dev inspection.

   Six synthetic `G`-shaped objects (same shape as the real
   localStorage['gnoti_personal'] blob), each built to demonstrate one
   qualitative MeasurementState outcome when run through
   Measurement.computeMeasurementState(). All dates are literal strings
   anchored to a fixed ASOF date — nothing here reads the system clock,
   so re-running against a fixture always produces the same output.

   Not wired into index.html/app.js — purely for measurement.test.js and
   measurement.inspect.js.
   ════════════════════════════════════════════════════ */
(function (global) {

  const ASOF = '2026-07-03'; // Friday

  // 19 expected (non-rest) training days from 2026-06-08 to 2026-07-03,
  // matching SCHEDULE.week in app.js:4-16 (Mon hyrox / Tue combat /
  // Wed rest / Thu strength / Fri combat / Sat active / Sun rest).
  const CAL = [
    ['2026-06-08', 'Mon', 'hyrox', 'HYROX Class'],
    ['2026-06-09', 'Tue', 'combat', 'Bags Class'],
    ['2026-06-11', 'Thu', 'strength', 'Strength Class'],
    ['2026-06-12', 'Fri', 'combat', 'Mitts Class'],
    ['2026-06-13', 'Sat', 'active', 'Sailing'],
    ['2026-06-15', 'Mon', 'hyrox', 'HYROX Class'],
    ['2026-06-16', 'Tue', 'combat', 'Bags Class'],
    ['2026-06-18', 'Thu', 'strength', 'Strength Class'],
    ['2026-06-19', 'Fri', 'combat', 'Mitts Class'],
    ['2026-06-20', 'Sat', 'active', 'Sailing'],
    ['2026-06-22', 'Mon', 'hyrox', 'HYROX Class'],
    ['2026-06-23', 'Tue', 'combat', 'Bags Class'],
    ['2026-06-25', 'Thu', 'strength', 'Strength Class'],
    ['2026-06-26', 'Fri', 'combat', 'Mitts Class'],
    ['2026-06-27', 'Sat', 'active', 'Sailing'],
    ['2026-06-29', 'Mon', 'hyrox', 'HYROX Class'],
    ['2026-06-30', 'Tue', 'combat', 'Bags Class'],
    ['2026-07-02', 'Thu', 'strength', 'Strength Class'],
    ['2026-07-03', 'Fri', 'combat', 'Mitts Class'],
  ];

  function mkLog({ idx, compliance, before, after, observation, categoryWeights, extraFields }) {
    const [date, day, type, title] = CAL[idx];
    const fields = {};
    if (compliance) fields.compliance = compliance;
    if (typeof before === 'number') fields.deltaIn = before;
    if (typeof after === 'number') fields.deltaOut = after;
    Object.assign(fields, extraFields || {});
    return {
      date, day, type, title, fields,
      observation: observation || '',
      coachNote: '',
      timestamp: `${date}T18:00:00.000Z`,
      planItemId: day,
      categoryWeights: categoryWeights || null,
    };
  }

  // Simulates a log written before planItemId/categoryWeights existed —
  // the keys are genuinely absent, not just null.
  function mkLegacyLog({ idx, compliance, before, after, observation, extraFields }) {
    const [date, day, type, title] = CAL[idx];
    const fields = {};
    if (compliance) fields.compliance = compliance;
    if (typeof before === 'number') fields.deltaIn = before;
    if (typeof after === 'number') fields.deltaOut = after;
    Object.assign(fields, extraFields || {});
    return { date, day, type, title, fields, observation: observation || '', coachNote: '', timestamp: `${date}T18:00:00.000Z` };
  }

  function profile(overrides) {
    return Object.assign({
      name: 'Alex',
      q1: 'Feel leaner and more athletic, moving better than I do now.',
      q2: 'The way my body feels and being able to keep up in class.',
      q3: 'If I made all my classes and felt strong by Friday.',
      createdAt: '2026-06-08T09:00:00.000Z',
    }, overrides);
  }

  /* ── 1. High adherence, positive response ─────────────────────────
     18 of 19 training days logged, 17 Full / 1 Partial, one day
     (2026-06-16) skipped entirely. After-score consistently higher
     than before-score. Expect: high adherenceRate, positiveRate ~1.0,
     long current streak, high confidence, no negative flags. */
  const FULL_FIELDS_1 = { weight: '181 lbs', food: 'clean, mostly protein and veg', output: 'hit target pace', load: 'normal', sleep: '7 hrs, decent', energy: '7/10', pain: 'none' };
  const WEIGHTING_1 = { weights: { composition: 20, performance: 35, capacity: 25, wellbeing: 20 }, reasoning: 'Performance-leaning based on stated goals.' };
  const highAdherencePositiveResponse = {
    profile: profile({ createdAt: '2026-06-08T09:00:00.000Z' }),
    weighting: WEIGHTING_1,
    logs: [
      mkLog({ idx: 0, compliance: 'Full', before: 2, after: 4, observation: 'Felt good.', categoryWeights: WEIGHTING_1.weights, extraFields: FULL_FIELDS_1 }),
      mkLog({ idx: 1, compliance: 'Full', before: 3, after: 5, observation: 'Strong session.', categoryWeights: WEIGHTING_1.weights, extraFields: FULL_FIELDS_1 }),
      mkLog({ idx: 2, compliance: 'Full', before: 2, after: 4, observation: 'Good pace.', categoryWeights: WEIGHTING_1.weights, extraFields: FULL_FIELDS_1 }),
      mkLog({ idx: 3, compliance: 'Full', before: 3, after: 5, observation: 'Sharp today.', categoryWeights: WEIGHTING_1.weights, extraFields: FULL_FIELDS_1 }),
      mkLog({ idx: 4, compliance: 'Full', before: 3, after: 4, observation: 'Easy recovery day.', categoryWeights: WEIGHTING_1.weights, extraFields: FULL_FIELDS_1 }),
      mkLog({ idx: 5, compliance: 'Full', before: 2, after: 4, observation: 'Solid.', categoryWeights: WEIGHTING_1.weights, extraFields: FULL_FIELDS_1 }),
      // idx 6 (2026-06-16) intentionally unlogged — a single gap.
      mkLog({ idx: 7, compliance: 'Full', before: 2, after: 4, observation: 'Back on track.', categoryWeights: WEIGHTING_1.weights, extraFields: FULL_FIELDS_1 }),
      mkLog({ idx: 8, compliance: 'Full', before: 3, after: 5, observation: 'Great rounds.', categoryWeights: WEIGHTING_1.weights, extraFields: FULL_FIELDS_1 }),
      mkLog({ idx: 9, compliance: 'Full', before: 3, after: 4, observation: 'Nice and easy.', categoryWeights: WEIGHTING_1.weights, extraFields: FULL_FIELDS_1 }),
      mkLog({ idx: 10, compliance: 'Partial', before: 2, after: 3, observation: 'Cut it short, low on time.', categoryWeights: WEIGHTING_1.weights, extraFields: FULL_FIELDS_1 }),
      mkLog({ idx: 11, compliance: 'Full', before: 3, after: 5, observation: 'Really clicked today.', categoryWeights: WEIGHTING_1.weights, extraFields: FULL_FIELDS_1 }),
      mkLog({ idx: 12, compliance: 'Full', before: 2, after: 4, observation: 'Consistent.', categoryWeights: WEIGHTING_1.weights, extraFields: FULL_FIELDS_1 }),
      mkLog({ idx: 13, compliance: 'Full', before: 3, after: 5, observation: 'Hands felt sharp.', categoryWeights: WEIGHTING_1.weights, extraFields: FULL_FIELDS_1 }),
      mkLog({ idx: 14, compliance: 'Full', before: 3, after: 4, observation: 'Good day on the water.', categoryWeights: WEIGHTING_1.weights, extraFields: FULL_FIELDS_1 }),
      mkLog({ idx: 15, compliance: 'Full', before: 2, after: 4, observation: 'Fresh start to the week.', categoryWeights: WEIGHTING_1.weights, extraFields: FULL_FIELDS_1 }),
      mkLog({ idx: 16, compliance: 'Full', before: 3, after: 5, observation: 'Best rounds yet.', categoryWeights: WEIGHTING_1.weights, extraFields: FULL_FIELDS_1 }),
      mkLog({ idx: 17, compliance: 'Full', before: 2, after: 4, observation: 'Steady.', categoryWeights: WEIGHTING_1.weights, extraFields: FULL_FIELDS_1 }),
      mkLog({ idx: 18, compliance: 'Full', before: 3, after: 5, observation: 'Closed the week strong.', categoryWeights: WEIGHTING_1.weights, extraFields: FULL_FIELDS_1 }),
    ],
  };

  /* ── 2. High adherence, negative response ──────────────────────────
     Same logging cadence/compliance pattern as (1), but after-score is
     consistently lower than before-score, and the gap widens over the
     four weeks. Expect: high adherenceRate, negativeRate ~1.0,
     declining_delta_trend flag, despite good compliance. */
  const WEIGHTING_2 = { weights: { composition: 15, performance: 40, capacity: 25, wellbeing: 20 }, reasoning: 'Performance-leaning; compliance is strong but sessions are leaving them worse off.' };
  const highAdherenceNegativeResponse = {
    profile: profile({ createdAt: '2026-06-08T09:00:00.000Z' }),
    weighting: WEIGHTING_2,
    logs: [
      mkLog({ idx: 0, compliance: 'Full', before: 3, after: 2, observation: 'Tired going in, tired coming out.', categoryWeights: WEIGHTING_2.weights, extraFields: FULL_FIELDS_1 }),
      mkLog({ idx: 1, compliance: 'Full', before: 3, after: 2, observation: 'Rough one.', categoryWeights: WEIGHTING_2.weights, extraFields: FULL_FIELDS_1 }),
      mkLog({ idx: 2, compliance: 'Full', before: 4, after: 3, observation: 'A little flat.', categoryWeights: WEIGHTING_2.weights, extraFields: FULL_FIELDS_1 }),
      mkLog({ idx: 3, compliance: 'Full', before: 3, after: 2, observation: 'Hands felt heavy.', categoryWeights: WEIGHTING_2.weights, extraFields: FULL_FIELDS_1 }),
      mkLog({ idx: 4, compliance: 'Full', before: 4, after: 3, observation: 'Manageable.', categoryWeights: WEIGHTING_2.weights, extraFields: FULL_FIELDS_1 }),
      mkLog({ idx: 5, compliance: 'Full', before: 3, after: 2, observation: 'Slower to recover than usual.', categoryWeights: WEIGHTING_2.weights, extraFields: FULL_FIELDS_1 }),
      // idx 6 unlogged.
      mkLog({ idx: 7, compliance: 'Full', before: 4, after: 2, observation: 'Wiped out.', categoryWeights: WEIGHTING_2.weights, extraFields: FULL_FIELDS_1 }),
      mkLog({ idx: 8, compliance: 'Full', before: 5, after: 3, observation: 'Pushed through but felt it.', categoryWeights: WEIGHTING_2.weights, extraFields: FULL_FIELDS_1 }),
      mkLog({ idx: 9, compliance: 'Full', before: 4, after: 2, observation: 'Legs heavy.', categoryWeights: WEIGHTING_2.weights, extraFields: FULL_FIELDS_1 }),
      mkLog({ idx: 10, compliance: 'Partial', before: 4, after: 2, observation: 'Cut it short.', categoryWeights: WEIGHTING_2.weights, extraFields: FULL_FIELDS_1 }),
      mkLog({ idx: 11, compliance: 'Full', before: 5, after: 2, observation: 'Struggled through the rounds.', categoryWeights: WEIGHTING_2.weights, extraFields: FULL_FIELDS_1 }),
      mkLog({ idx: 12, compliance: 'Full', before: 5, after: 2, observation: 'Depleted by Thursday again.', categoryWeights: WEIGHTING_2.weights, extraFields: FULL_FIELDS_1 }),
      mkLog({ idx: 13, compliance: 'Full', before: 4, after: 1, observation: 'Rough one, hands slow.', categoryWeights: WEIGHTING_2.weights, extraFields: FULL_FIELDS_1 }),
      mkLog({ idx: 14, compliance: 'Full', before: 5, after: 2, observation: 'Sailed but felt drained.', categoryWeights: WEIGHTING_2.weights, extraFields: FULL_FIELDS_1 }),
      mkLog({ idx: 15, compliance: 'Full', before: 5, after: 1, observation: 'Really struggled.', categoryWeights: WEIGHTING_2.weights, extraFields: FULL_FIELDS_1 }),
      mkLog({ idx: 16, compliance: 'Full', before: 5, after: 2, observation: 'Still showing up, still flat.', categoryWeights: WEIGHTING_2.weights, extraFields: FULL_FIELDS_1 }),
      mkLog({ idx: 17, compliance: 'Full', before: 5, after: 1, observation: 'Worn down.', categoryWeights: WEIGHTING_2.weights, extraFields: FULL_FIELDS_1 }),
      mkLog({ idx: 18, compliance: 'Full', before: 5, after: 2, observation: 'Compliant but exhausted.', categoryWeights: WEIGHTING_2.weights, extraFields: FULL_FIELDS_1 }),
    ],
  };

  /* ── 3. Low adherence, low readiness ───────────────────────────────
     Only 7 of 19 training days logged (2 Full, 2 Partial, 3 Missed),
     and nothing logged in the final 10 days before ASOF. Before/after
     scores are low on the days that were logged. Expect: low
     adherenceRate, high_missed_rate flag, missing_recent_logs flag,
     short/zero current streak, large current gap. */
  const WEIGHTING_3 = { weights: { composition: 25, performance: 20, capacity: 20, wellbeing: 35 }, reasoning: 'Wellbeing-leaning given how often they mention feeling run down.' };
  const lowAdherenceLowReadiness = {
    profile: profile({ createdAt: '2026-06-08T09:00:00.000Z' }),
    weighting: WEIGHTING_3,
    logs: [
      mkLog({ idx: 0, compliance: 'Partial', before: 2, after: 2, observation: 'Low energy all day.', categoryWeights: WEIGHTING_3.weights, extraFields: { sleep: 'poor, 5 hrs', energy: '3/10' } }),
      mkLog({ idx: 1, compliance: 'Missed', observation: 'Skipped, too fatigued.', categoryWeights: WEIGHTING_3.weights, extraFields: { sleep: 'poor', energy: '2/10' } }),
      mkLog({ idx: 3, compliance: 'Full', before: 2, after: 2, observation: 'Made it but slow.', categoryWeights: WEIGHTING_3.weights, extraFields: { sleep: 'okay, 6 hrs', energy: '4/10' } }),
      mkLog({ idx: 4, compliance: 'Missed', observation: 'Slept through it.', categoryWeights: WEIGHTING_3.weights, extraFields: { sleep: 'poor', energy: '2/10' } }),
      mkLog({ idx: 5, compliance: 'Missed', observation: 'Rough week, skipped.', categoryWeights: WEIGHTING_3.weights, extraFields: { sleep: 'poor', energy: '3/10' } }),
      mkLog({ idx: 8, compliance: 'Partial', before: 1, after: 2, observation: 'Barely got through it.', categoryWeights: WEIGHTING_3.weights, extraFields: { sleep: 'poor, 5 hrs', energy: '3/10' } }),
      mkLog({ idx: 11, compliance: 'Full', before: 2, after: 1, observation: 'Felt worse after, oddly.', categoryWeights: WEIGHTING_3.weights, extraFields: { sleep: 'okay', energy: '4/10' } }),
      // idx 2, 6, 7, 9, 10, 12-18 unlogged — nothing logged in the final
      // 10 days before ASOF (last log is idx 11, 2026-06-23).
    ],
  };

  /* ── 4. Sparse data / low confidence ───────────────────────────────
     Only 2 logs total, far apart, profile predates the first log by a
     week, and neither log carries the full field set (no observation,
     no categoryWeights, one missing before/after entirely). Expect:
     totalLogs=2, confidence 'low' across the board, deltaTrend
     direction 'insufficient_data', missing_recent_logs and
     low_data_quality flags both set. */
  const WEIGHTING_4 = { weights: { composition: 25, performance: 25, capacity: 25, wellbeing: 25 }, reasoning: 'Live inference unavailable right now — placeholder weighting.' };
  const sparseLowConfidence = {
    profile: profile({ createdAt: '2026-06-01T09:00:00.000Z' }),
    weighting: WEIGHTING_4,
    logs: [
      mkLog({ idx: 1, compliance: 'Full', before: 3, after: 4, observation: '' }),
      mkLog({ idx: 14, compliance: 'Partial', observation: '' }),
    ],
  };

  /* ── 5. Logs without category weights (pre-migration shape) ───────
     G.weighting exists at the top level, but every individual log
     predates the categoryWeights-snapshot field (and planItemId) —
     the keys are absent, not null. Expect: categorySupport still
     computable from current weighting, but categorySupport confidence
     is low/none and the no_category_weight_data flag is set. Adherence
     and delta-trend metrics are unaffected, since they don't depend on
     categoryWeights. */
  const WEIGHTING_5 = { weights: { composition: 20, performance: 30, capacity: 25, wellbeing: 25 }, reasoning: 'Balanced, slightly performance-leaning.' };
  const logsWithoutCategoryWeights = {
    profile: profile({ createdAt: '2026-06-08T09:00:00.000Z' }),
    weighting: WEIGHTING_5,
    logs: [
      mkLegacyLog({ idx: 0, compliance: 'Full', before: 2, after: 3, observation: 'Solid.', extraFields: { sleep: '7 hrs', energy: '6/10' } }),
      mkLegacyLog({ idx: 1, compliance: 'Full', before: 3, after: 4, observation: 'Good pace.', extraFields: { sleep: '7 hrs', energy: '6/10' } }),
      mkLegacyLog({ idx: 2, compliance: 'Full', before: 2, after: 3, observation: 'Fine.', extraFields: { sleep: '6.5 hrs', energy: '5/10' } }),
      mkLegacyLog({ idx: 3, compliance: 'Partial', before: 3, after: 3, observation: 'Cut short.', extraFields: { sleep: '6 hrs', energy: '5/10' } }),
      mkLegacyLog({ idx: 5, compliance: 'Full', before: 2, after: 4, observation: 'Strong.', extraFields: { sleep: '7.5 hrs', energy: '7/10' } }),
      mkLegacyLog({ idx: 7, compliance: 'Full', before: 3, after: 4, observation: 'Good.', extraFields: { sleep: '7 hrs', energy: '6/10' } }),
      mkLegacyLog({ idx: 8, compliance: 'Full', before: 2, after: 3, observation: 'Okay.', extraFields: { sleep: '6.5 hrs', energy: '5/10' } }),
      mkLegacyLog({ idx: 10, compliance: 'Partial', before: 3, after: 4, observation: 'Short on time.', extraFields: { sleep: '7 hrs', energy: '6/10' } }),
      mkLegacyLog({ idx: 12, compliance: 'Full', before: 2, after: 3, observation: 'Fine.', extraFields: { sleep: '7 hrs', energy: '6/10' } }),
      mkLegacyLog({ idx: 14, compliance: 'Full', before: 3, after: 4, observation: 'Good day.', extraFields: { sleep: '7.5 hrs', energy: '7/10' } }),
      mkLegacyLog({ idx: 16, compliance: 'Full', before: 2, after: 4, observation: 'Strong finish.', extraFields: { sleep: '7 hrs', energy: '6/10' } }),
      mkLegacyLog({ idx: 18, compliance: 'Full', before: 3, after: 4, observation: 'Solid week.', extraFields: { sleep: '7 hrs', energy: '6/10' } }),
    ],
  };

  /* ── 6. Logs with category weights (distinctive skew) ─────────────
     Every log carries a categoryWeights snapshot with a deliberately
     lopsided weighting (composition 5%, wellbeing 45%). Composition is
     below the app's 10% active-field threshold (app.js:204), so
     composition fields (weight/food) are never present — demonstrating
     a clean 0 vs. non-zero fieldFillRate split across categories.
     Expect: categorySupport shows composition weightedSupportScore ~0,
     wellbeing/performance/capacity high. */
  const WEIGHTING_6 = { weights: { composition: 5, performance: 20, capacity: 30, wellbeing: 45 }, reasoning: 'Wellbeing dominates — they said sustainability matters most.' };
  const FIELDS_NO_COMPOSITION = { output: 'steady pace', load: 'moderate', sleep: '7.5 hrs, solid', energy: '7/10', pain: 'none' };
  const logsWithCategoryWeights = {
    profile: profile({ createdAt: '2026-06-08T09:00:00.000Z' }),
    weighting: WEIGHTING_6,
    logs: [
      mkLog({ idx: 0, compliance: 'Full', before: 2, after: 4, observation: 'Good.', categoryWeights: WEIGHTING_6.weights, extraFields: FIELDS_NO_COMPOSITION }),
      mkLog({ idx: 1, compliance: 'Full', before: 2, after: 4, observation: 'Solid.', categoryWeights: WEIGHTING_6.weights, extraFields: FIELDS_NO_COMPOSITION }),
      mkLog({ idx: 2, compliance: 'Full', before: 2, after: 4, observation: 'Fine.', categoryWeights: WEIGHTING_6.weights, extraFields: FIELDS_NO_COMPOSITION }),
      mkLog({ idx: 3, compliance: 'Full', before: 2, after: 4, observation: 'Good rounds.', categoryWeights: WEIGHTING_6.weights, extraFields: FIELDS_NO_COMPOSITION }),
      mkLog({ idx: 4, compliance: 'Full', before: 2, after: 4, observation: 'Easy day.', categoryWeights: WEIGHTING_6.weights, extraFields: FIELDS_NO_COMPOSITION }),
      mkLog({ idx: 5, compliance: 'Full', before: 2, after: 4, observation: 'Steady.', categoryWeights: WEIGHTING_6.weights, extraFields: FIELDS_NO_COMPOSITION }),
      // idx 6 unlogged.
      mkLog({ idx: 7, compliance: 'Full', before: 2, after: 4, observation: 'Good.', categoryWeights: WEIGHTING_6.weights, extraFields: FIELDS_NO_COMPOSITION }),
      mkLog({ idx: 8, compliance: 'Partial', before: 2, after: 3, observation: 'Cut short.', categoryWeights: WEIGHTING_6.weights, extraFields: FIELDS_NO_COMPOSITION }),
      // idx 9 unlogged.
      mkLog({ idx: 10, compliance: 'Full', before: 2, after: 4, observation: 'Fine.', categoryWeights: WEIGHTING_6.weights, extraFields: FIELDS_NO_COMPOSITION }),
      mkLog({ idx: 11, compliance: 'Full', before: 2, after: 4, observation: 'Good.', categoryWeights: WEIGHTING_6.weights, extraFields: FIELDS_NO_COMPOSITION }),
      mkLog({ idx: 12, compliance: 'Full', before: 2, after: 4, observation: 'Solid.', categoryWeights: WEIGHTING_6.weights, extraFields: FIELDS_NO_COMPOSITION }),
      // idx 13 unlogged.
      mkLog({ idx: 14, compliance: 'Full', before: 2, after: 4, observation: 'Good day.', categoryWeights: WEIGHTING_6.weights, extraFields: FIELDS_NO_COMPOSITION }),
      mkLog({ idx: 15, compliance: 'Partial', before: 2, after: 3, observation: 'Short on time.', categoryWeights: WEIGHTING_6.weights, extraFields: FIELDS_NO_COMPOSITION }),
      mkLog({ idx: 16, compliance: 'Full', before: 2, after: 4, observation: 'Strong.', categoryWeights: WEIGHTING_6.weights, extraFields: FIELDS_NO_COMPOSITION }),
      // idx 17 unlogged.
      mkLog({ idx: 18, compliance: 'Full', before: 2, after: 4, observation: 'Closed well.', categoryWeights: WEIGHTING_6.weights, extraFields: FIELDS_NO_COMPOSITION }),
    ],
  };

  const SCENARIOS = {
    highAdherencePositiveResponse: { id: 'highAdherencePositiveResponse', title: 'High adherence, positive response', G: highAdherencePositiveResponse, asOfDate: ASOF },
    highAdherenceNegativeResponse: { id: 'highAdherenceNegativeResponse', title: 'High adherence, negative response', G: highAdherenceNegativeResponse, asOfDate: ASOF },
    lowAdherenceLowReadiness: { id: 'lowAdherenceLowReadiness', title: 'Low adherence, low readiness', G: lowAdherenceLowReadiness, asOfDate: ASOF },
    sparseLowConfidence: { id: 'sparseLowConfidence', title: 'Sparse data / low confidence', G: sparseLowConfidence, asOfDate: ASOF },
    logsWithoutCategoryWeights: { id: 'logsWithoutCategoryWeights', title: 'Logs without category weights', G: logsWithoutCategoryWeights, asOfDate: ASOF },
    logsWithCategoryWeights: { id: 'logsWithCategoryWeights', title: 'Logs with category weights', G: logsWithCategoryWeights, asOfDate: ASOF },
  };

  const api = { SCENARIOS, ASOF };
  global.MeasurementFixtures = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
