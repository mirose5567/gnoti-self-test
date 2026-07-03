/* ════════════════════════════════════════════════════
   Tests for baselines.js, run via: node --test
   ════════════════════════════════════════════════════ */
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  getHighPriorityCategories,
  emptyBaselines,
  parseBaselineForCategory,
  validateBaselines,
  parseOptionalNumber,
  parseOptionalText,
} = require('./baselines.js');

test('getHighPriorityCategories: selects categories clearly above an even split', () => {
  const result = getHighPriorityCategories({ composition: 10, performance: 45, capacity: 15, wellbeing: 30 });
  assert.deepEqual(result.sort(), ['performance', 'wellbeing'].sort());
});

test('getHighPriorityCategories: falls back to the single top category on an even split', () => {
  const result = getHighPriorityCategories({ composition: 25, performance: 25, capacity: 25, wellbeing: 25 });
  assert.equal(result.length, 1);
  assert.ok(['composition', 'performance', 'capacity', 'wellbeing'].includes(result[0]));
});

test('getHighPriorityCategories: always returns at least one category when weights exist', () => {
  const result = getHighPriorityCategories({ composition: 28, performance: 24, capacity: 24, wellbeing: 24 });
  assert.equal(result.length, 1);
  assert.equal(result[0], 'composition');
});

test('getHighPriorityCategories: handles missing/empty weights without throwing', () => {
  assert.deepEqual(getHighPriorityCategories(null), []);
  assert.deepEqual(getHighPriorityCategories(undefined), []);
});

test('emptyBaselines: always has all four categories, asked reflects priority', () => {
  const baselines = emptyBaselines(['performance', 'wellbeing']);
  assert.equal(baselines.composition.asked, false);
  assert.equal(baselines.performance.asked, true);
  assert.equal(baselines.capacity.asked, false);
  assert.equal(baselines.wellbeing.asked, true);
  // Every field is explicitly null, never omitted, for a not-asked category.
  assert.deepEqual(baselines.composition, { asked: false, bodyWeight: null, waistMeasurement: null, measurementCadence: null });
});

test('emptyBaselines: no high-priority categories still returns full shape', () => {
  const baselines = emptyBaselines([]);
  for (const key of ['composition', 'performance', 'capacity', 'wellbeing']) {
    assert.equal(baselines[key].asked, false);
  }
});

test('parseOptionalNumber: blank/unparseable input becomes null, not 0', () => {
  assert.equal(parseOptionalNumber(''), null);
  assert.equal(parseOptionalNumber('   '), null);
  assert.equal(parseOptionalNumber(null), null);
  assert.equal(parseOptionalNumber(undefined), null);
  assert.equal(parseOptionalNumber('not a number'), null);
  assert.equal(parseOptionalNumber('182'), 182);
  assert.equal(parseOptionalNumber('182 lbs'), 182);
  assert.equal(parseOptionalNumber('0'), 0); // a real, meaningful zero must survive
});

test('parseOptionalText: blank input becomes null, whitespace trimmed', () => {
  assert.equal(parseOptionalText(''), null);
  assert.equal(parseOptionalText('   '), null);
  assert.equal(parseOptionalText(null), null);
  assert.equal(parseOptionalText('  hello  '), 'hello');
});

test('parseBaselineForCategory: composition — partial input leaves the rest null', () => {
  const b = parseBaselineForCategory('composition', { bodyWeight: '182', waistMeasurement: '' });
  assert.deepEqual(b, { asked: true, bodyWeight: 182, waistMeasurement: null, measurementCadence: null });
});

test('parseBaselineForCategory: composition — invalid cadence value is stored as unknown, not passed through', () => {
  const b = parseBaselineForCategory('composition', { measurementCadence: 'Whenever I feel like it' });
  assert.equal(b.measurementCadence, null);
});

test('parseBaselineForCategory: performance — full input parses correctly', () => {
  const b = parseBaselineForCategory('performance', {
    targetName: 'Sub-25 5k', metricName: '5k time', unit: 'minutes',
    direction: 'lower_is_better', baselineValue: '28.5', targetValue: '25', retestCadence: 'Monthly',
  });
  assert.deepEqual(b, {
    asked: true, targetName: 'Sub-25 5k', metricName: '5k time', unit: 'minutes',
    direction: 'lower_is_better', baselineValue: 28.5, targetValue: 25, retestCadence: 'Monthly',
  });
});

test('parseBaselineForCategory: performance — invalid direction is stored as unknown', () => {
  const b = parseBaselineForCategory('performance', { direction: 'sideways' });
  assert.equal(b.direction, null);
});

test('parseBaselineForCategory: performance — all fields omitted stays fully unknown, not zero', () => {
  const b = parseBaselineForCategory('performance', {});
  assert.deepEqual(b, {
    asked: true, targetName: null, metricName: null, unit: null,
    direction: null, baselineValue: null, targetValue: null, retestCadence: null,
  });
});

test('parseBaselineForCategory: capacity parses numeric fields', () => {
  const b = parseBaselineForCategory('capacity', { currentWeeklySessions: '4', currentWeeklyMinutes: '', desiredWeeklyCapacity: '5' });
  assert.deepEqual(b, { asked: true, currentWeeklySessions: 4, currentWeeklyMinutes: null, desiredWeeklyCapacity: 5 });
});

test('parseBaselineForCategory: wellbeing parses free text fields', () => {
  const b = parseBaselineForCategory('wellbeing', { desiredFeltState: 'energized, not run down', warningSigns: '', protectAgainst: 'burnout' });
  assert.deepEqual(b, { asked: true, desiredFeltState: 'energized, not run down', warningSigns: null, protectAgainst: 'burnout' });
});

test('parseBaselineForCategory: unknown category throws', () => {
  assert.throws(() => parseBaselineForCategory('madeUp', {}));
});

test('parseBaselineForCategory: missing raw input defaults to fully unknown', () => {
  const b = parseBaselineForCategory('wellbeing', undefined);
  assert.deepEqual(b, { asked: true, desiredFeltState: null, warningSigns: null, protectAgainst: null });
});

test('validateBaselines: a freshly-built empty shape is always valid', () => {
  const baselines = emptyBaselines(['capacity']);
  assert.equal(validateBaselines(baselines).valid, true);
});

test('validateBaselines: a fully populated valid shape passes', () => {
  const baselines = emptyBaselines(['composition', 'performance', 'capacity', 'wellbeing']);
  baselines.composition = parseBaselineForCategory('composition', { bodyWeight: '182', waistMeasurement: '34', measurementCadence: 'Weekly' });
  baselines.performance = parseBaselineForCategory('performance', { direction: 'higher_is_better', baselineValue: '10' });
  baselines.capacity = parseBaselineForCategory('capacity', { currentWeeklySessions: '4' });
  baselines.wellbeing = parseBaselineForCategory('wellbeing', { desiredFeltState: 'steady energy' });
  assert.equal(validateBaselines(baselines).valid, true);
});

test('validateBaselines: rejects non-object input', () => {
  assert.equal(validateBaselines(null).valid, false);
  assert.equal(validateBaselines('nope').valid, false);
  assert.equal(validateBaselines([]).valid, false);
});

test('validateBaselines: catches a malformed field even if hand-constructed', () => {
  const baselines = emptyBaselines(['composition']);
  baselines.composition.bodyWeight = '182'; // string, not number — should never happen via parseBaselineForCategory, but storage could be tampered with
  const result = validateBaselines(baselines);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(e => e.includes('bodyWeight')));
});

test('validateBaselines: catches an invalid direction value', () => {
  const baselines = emptyBaselines(['performance']);
  baselines.performance.direction = 'sideways';
  const result = validateBaselines(baselines);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(e => e.includes('direction')));
});
