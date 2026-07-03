/* ════════════════════════════════════════════════════
   Tests for measurement.js, run via: node --test

   No dependencies, no package.json needed — Node's built-in test
   runner and assert module are enough. Covers (a) the pure-function
   core with hand-built minimal cases, and (b) the six synthetic
   fixture scenarios in measurement.fixtures.js, asserted against the
   qualitative characteristic each one is meant to demonstrate.
   ════════════════════════════════════════════════════ */
const test = require('node:test');
const assert = require('node:assert/strict');
const { computeMeasurementState, formatComputedStateForPrompt, validatePlanCategoryWeights } = require('./measurement.js');
const { SCENARIOS, ASOF } = require('./measurement.fixtures.js');

function allTime(list) { return list.find(w => w.windowDays === null); }

test('empty state: no profile, no weighting, no logs', () => {
  const state = computeMeasurementState({ profile: null, weighting: null, logs: [] }, { asOfDate: '2026-07-03' });
  assert.equal(state.dataQuality.totalLogs, 0);
  assert.equal(state.dataQuality.completeness, 0);
  assert.equal(state.latestEvent.date, null);
  assert.equal(allTime(state.globalAdherence).expectedTrainingDays, 0);
  assert.equal(allTime(state.globalAdherence).adherenceRate, null);
  assert.equal(state.categorySupport, null);
  assert.deepEqual(state.flags, ['no_logs_yet']);
  assert.equal(state.confidence.overall, 'none');
  assert.equal(state.changeSincePrevious.hasPrevious, false);
});

test('computeMeasurementState requires an explicit asOfDate', () => {
  assert.throws(() => computeMeasurementState({ profile: null, weighting: null, logs: [] }, {}));
});

test('determinism: same input produces byte-identical output', () => {
  const G = SCENARIOS.highAdherencePositiveResponse.G;
  const a = computeMeasurementState(G, { asOfDate: ASOF });
  const b = computeMeasurementState(G, { asOfDate: ASOF });
  assert.deepEqual(a, b);
});

test('backward compatibility: logs missing planItemId/categoryWeights do not throw', () => {
  const G = { profile: { createdAt: '2026-06-08T00:00:00.000Z' }, weighting: { weights: { composition: 25, performance: 25, capacity: 25, wellbeing: 25 } }, logs: [
    { date: '2026-06-09', day: 'Tue', type: 'combat', title: 'Bags Class', fields: { compliance: 'Full', deltaIn: 3, deltaOut: 4 }, observation: 'fine', coachNote: '', timestamp: '2026-06-09T18:00:00.000Z' },
  ] };
  assert.doesNotThrow(() => computeMeasurementState(G, { asOfDate: '2026-07-03' }));
  const state = computeMeasurementState(G, { asOfDate: '2026-07-03' });
  assert.equal(state.dataQuality.logsWithCategoryWeights, 0);
  // Weighting exists at the top level but no log carries a snapshot — zero
  // direct evidence, so confidence is 'none', not merely 'low'.
  assert.equal(state.confidence.categorySupport, 'none');
});

test('logs dated after asOfDate are excluded from a past snapshot', () => {
  const G = SCENARIOS.highAdherencePositiveResponse.G;
  const past = computeMeasurementState(G, { asOfDate: '2026-06-30' });
  assert.equal(past.latestEvent.date, '2026-06-30');
  assert.ok(past.dataQuality.totalLogs < G.logs.length);
});

test('free text is checked for presence only, never content', () => {
  const base = SCENARIOS.highAdherencePositiveResponse.G;
  const alarming = JSON.parse(JSON.stringify(base));
  alarming.logs[0].observation = 'I think I am injured and burning out and my body composition is falling apart';
  const stateBase = computeMeasurementState(base, { asOfDate: ASOF });
  const stateAlarming = computeMeasurementState(alarming, { asOfDate: ASOF });
  assert.deepEqual(stateBase, stateAlarming);
});

test('scenario 1: high adherence, positive response', () => {
  const s = SCENARIOS.highAdherencePositiveResponse;
  const state = computeMeasurementState(s.G, { asOfDate: s.asOfDate });
  const adherence = allTime(state.globalAdherence);
  const responseRates = allTime(state.responseRates);
  assert.ok(adherence.adherenceRate > 0.8, `expected high adherence, got ${adherence.adherenceRate}`);
  assert.equal(responseRates.positiveRate, 1);
  assert.equal(responseRates.negativeRate, 0);
  assert.ok(state.streaksGaps.currentStreak >= 10, `expected a long current streak, got ${state.streaksGaps.currentStreak}`);
  assert.equal(state.confidence.overall, 'high');
  assert.ok(!state.flags.includes('high_missed_rate'));
  assert.ok(!state.flags.includes('declining_delta_trend'));
});

test('scenario 2: high adherence, negative response', () => {
  const s = SCENARIOS.highAdherenceNegativeResponse;
  const state = computeMeasurementState(s.G, { asOfDate: s.asOfDate });
  const adherence = allTime(state.globalAdherence);
  const responseRates = allTime(state.responseRates);
  const deltaTrend = allTime(state.deltaTrends);
  assert.ok(adherence.adherenceRate > 0.8, `expected high adherence, got ${adherence.adherenceRate}`);
  assert.ok(responseRates.negativeRate > 0.8, `expected mostly negative response, got ${responseRates.negativeRate}`);
  assert.equal(deltaTrend.direction, 'declining');
  assert.ok(state.flags.includes('declining_delta_trend'));
  assert.ok(!state.flags.includes('high_missed_rate'));
});

test('scenario 3: low adherence, low readiness', () => {
  const s = SCENARIOS.lowAdherenceLowReadiness;
  const state = computeMeasurementState(s.G, { asOfDate: s.asOfDate });
  const adherence = allTime(state.globalAdherence);
  assert.ok(adherence.adherenceRate < 0.3, `expected low adherence, got ${adherence.adherenceRate}`);
  assert.ok(state.flags.includes('high_missed_rate'));
  assert.ok(state.flags.includes('missing_recent_logs'));
  assert.equal(state.streaksGaps.currentStreak, 0);
  assert.ok(state.streaksGaps.currentGapDays >= 10, `expected a large current gap, got ${state.streaksGaps.currentGapDays}`);
});

test('scenario 4: sparse data / low confidence', () => {
  const s = SCENARIOS.sparseLowConfidence;
  const state = computeMeasurementState(s.G, { asOfDate: s.asOfDate });
  assert.equal(state.dataQuality.totalLogs, 2);
  assert.equal(state.confidence.overall, 'low');
  assert.equal(state.confidence.deltaTrend, 'low');
  assert.equal(allTime(state.deltaTrends).direction, 'insufficient_data');
  assert.ok(state.flags.includes('missing_recent_logs'));
  assert.ok(state.flags.includes('low_data_quality'));
});

test('scenario 5: logs without category weights', () => {
  const s = SCENARIOS.logsWithoutCategoryWeights;
  const state = computeMeasurementState(s.G, { asOfDate: s.asOfDate });
  assert.equal(state.dataQuality.logsWithCategoryWeights, 0);
  assert.notEqual(state.categorySupport, null); // still computable from top-level G.weighting
  assert.equal(state.confidence.categorySupport, 'none');
  assert.ok(state.flags.includes('no_category_weight_data'));
  // Adherence/delta metrics are unaffected by the missing categoryWeights snapshot.
  assert.ok(allTime(state.globalAdherence).adherenceRate > 0.5);
});

test('scenario 6: logs with category weights show differentiated support', () => {
  const s = SCENARIOS.logsWithCategoryWeights;
  const state = computeMeasurementState(s.G, { asOfDate: s.asOfDate });
  assert.equal(state.confidence.categorySupport, 'high');
  assert.ok(!state.flags.includes('no_category_weight_data'));
  const byCategory = Object.fromEntries(state.categorySupport.map(c => [c.category, c]));
  assert.equal(byCategory.composition.fieldFillRate, 0, 'composition is below the 10% active-field threshold and should never be filled');
  assert.ok(byCategory.wellbeing.fieldFillRate > 0.9, 'wellbeing fields should be filled on nearly every log');
  assert.ok(byCategory.wellbeing.weightedSupportScore > byCategory.composition.weightedSupportScore);
  assert.ok(byCategory.capacity.weightedSupportScore > byCategory.performance.weightedSupportScore);
});

test('formatComputedStateForPrompt: includes all five evidence categories', () => {
  const state = computeMeasurementState(SCENARIOS.highAdherencePositiveResponse.G, { asOfDate: ASOF });
  const text = formatComputedStateForPrompt(state);
  assert.match(text, /Process evidence/);
  assert.match(text, /Outcome evidence/);
  assert.match(text, /Subjective response/);
  assert.match(text, /Confidence:/);
  assert.match(text, /Unknowns\/flags/);
});

test('formatComputedStateForPrompt: handles null/empty state without throwing', () => {
  const state = computeMeasurementState({ profile: null, weighting: null, logs: [] }, { asOfDate: ASOF });
  assert.doesNotThrow(() => formatComputedStateForPrompt(state));
  const text = formatComputedStateForPrompt(state);
  assert.match(text, /n\/a/);
});

test('formatComputedStateForPrompt: forbids outcome claims when outcome confidence is none', () => {
  const state = computeMeasurementState({ profile: null, weighting: null, logs: [] }, { asOfDate: ASOF });
  assert.equal(state.confidence.deltaTrend, 'none');
  const text = formatComputedStateForPrompt(state);
  assert.match(text, /no outcome claim of any kind is supported/);
});

test('formatComputedStateForPrompt: does not include the outcome guardrail when outcome data exists', () => {
  const state = computeMeasurementState(SCENARIOS.highAdherencePositiveResponse.G, { asOfDate: ASOF });
  assert.notEqual(state.confidence.deltaTrend, 'none');
  const text = formatComputedStateForPrompt(state);
  assert.doesNotMatch(text, /no outcome claim of any kind is supported/);
});

test('validatePlanCategoryWeights: valid inputs', () => {
  assert.equal(validatePlanCategoryWeights(undefined).valid, true);
  assert.equal(validatePlanCategoryWeights(null).valid, true);
  assert.equal(validatePlanCategoryWeights({}).valid, true);
  assert.equal(validatePlanCategoryWeights({ wellbeing: 1 }).valid, true);
  assert.equal(validatePlanCategoryWeights({ composition: 0, performance: 0.5, capacity: 1, wellbeing: 0.25 }).valid, true);
});

test('validatePlanCategoryWeights: invalid inputs', () => {
  assert.equal(validatePlanCategoryWeights({ composition: 1.5 }).valid, false);
  assert.equal(validatePlanCategoryWeights({ composition: -0.1 }).valid, false);
  assert.equal(validatePlanCategoryWeights({ composition: '0.5' }).valid, false);
  assert.equal(validatePlanCategoryWeights({ composition: NaN }).valid, false);
  assert.equal(validatePlanCategoryWeights({ madeUpCategory: 0.5 }).valid, false);
  assert.equal(validatePlanCategoryWeights('not an object').valid, false);
  assert.equal(validatePlanCategoryWeights([0.5]).valid, false);
  assert.equal(validatePlanCategoryWeights(42).valid, false);
});

test('planCategorySupport: known weights average correctly across logs', () => {
  const G = {
    profile: { createdAt: '2026-06-08T00:00:00.000Z' },
    weighting: null,
    logs: [
      { date: '2026-06-08', day: 'Mon', type: 'hyrox', title: 'HYROX Class', fields: {}, observation: '' },
      { date: '2026-06-09', day: 'Tue', type: 'combat', title: 'Bags Class', fields: {}, observation: '' },
      { date: '2026-06-10', day: 'Wed', type: 'rest', title: 'Rest', fields: {}, observation: '' },
    ],
  };
  const state = computeMeasurementState(G, { asOfDate: '2026-06-10' });
  const byCategory = Object.fromEntries(state.planCategorySupport.map(c => [c.category, c]));
  assert.equal(byCategory.capacity.knownLogCount, 2);
  assert.equal(byCategory.capacity.totalLogCount, 3);
  assert.equal(byCategory.capacity.meanWeight, (0.8 + 0.5) / 2);
});

test('planCategorySupport: a plan item entirely lacking metadata is unknown, not zero', () => {
  const G = {
    profile: { createdAt: '2026-06-10T00:00:00.000Z' },
    weighting: null,
    logs: [{ date: '2026-06-10', day: 'Wed', type: 'rest', title: 'Rest', fields: {}, observation: '' }],
  };
  const state = computeMeasurementState(G, { asOfDate: '2026-06-10' });
  for (const c of state.planCategorySupport) {
    assert.equal(c.knownLogCount, 0);
    assert.equal(c.meanWeight, null);
  }
  assert.equal(state.confidence.planCategorySupport, 'none');
  assert.ok(state.flags.includes('no_plan_category_weight_data'));
});

test('planCategorySupport: invalid plan metadata is rejected wholesale, not partially applied', () => {
  const G = {
    profile: { createdAt: '2026-06-08T00:00:00.000Z' },
    weighting: null,
    logs: [{ date: '2026-06-08', day: 'Mon', type: 'hyrox', title: 'HYROX Class', fields: {}, observation: '' }],
  };
  const badWeights = { Mon: { composition: 1.5 } }; // out of range — the whole entry should be rejected
  const state = computeMeasurementState(G, { asOfDate: '2026-06-08', planCategoryWeights: badWeights });
  for (const c of state.planCategorySupport) {
    assert.equal(c.knownLogCount, 0);
    assert.equal(c.meanWeight, null);
  }
});

test('planCategorySupport: legacy logs without planItemId still resolve via day', () => {
  const G = {
    profile: { createdAt: '2026-06-08T00:00:00.000Z' },
    weighting: null,
    logs: [{ date: '2026-06-08', day: 'Mon', type: 'hyrox', title: 'HYROX Class', fields: { compliance: 'Full' }, observation: '' }],
  };
  const state = computeMeasurementState(G, { asOfDate: '2026-06-08' });
  const byCategory = Object.fromEntries(state.planCategorySupport.map(c => [c.category, c]));
  assert.equal(byCategory.capacity.knownLogCount, 1);
  assert.equal(byCategory.capacity.meanWeight, 0.8);
});

test('scenario 1: default plan category weights populate from the real schedule days', () => {
  const s = SCENARIOS.highAdherencePositiveResponse;
  const state = computeMeasurementState(s.G, { asOfDate: s.asOfDate });
  assert.equal(state.planCategorySupport.length, 4);
  const byCategory = Object.fromEntries(state.planCategorySupport.map(c => [c.category, c]));
  assert.ok(byCategory.capacity.knownLogCount > 0);
  assert.ok(byCategory.capacity.meanWeight > 0);
  assert.equal(state.confidence.planCategorySupport, 'high');
  assert.ok(!state.flags.includes('no_plan_category_weight_data'));
});

test('changeSincePrevious reflects a real delta between two computations', () => {
  const s = SCENARIOS.highAdherencePositiveResponse;
  const before = computeMeasurementState(s.G, { asOfDate: '2026-06-30' });
  const withHistory = { ...s.G, measurementState: before };
  const after = computeMeasurementState(withHistory, { asOfDate: s.asOfDate });
  assert.equal(after.changeSincePrevious.hasPrevious, true);
  assert.ok(after.streaksGaps.currentStreak >= before.streaksGaps.currentStreak);
});
