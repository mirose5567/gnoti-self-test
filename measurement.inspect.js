/* ════════════════════════════════════════════════════
   Dev inspection CLI — prints computed MeasurementState for one or all
   synthetic fixture scenarios, for manual review.

   Usage:
     node measurement.inspect.js                        # all scenarios
     node measurement.inspect.js highAdherencePositiveResponse

   Not wired into the app — a standalone read-only script.
   ════════════════════════════════════════════════════ */
const { computeMeasurementState } = require('./measurement.js');
const { SCENARIOS } = require('./measurement.fixtures.js');

const requested = process.argv[2];
const ids = requested ? [requested] : Object.keys(SCENARIOS);

for (const id of ids) {
  const scenario = SCENARIOS[id];
  if (!scenario) {
    console.error(`Unknown scenario "${id}". Available: ${Object.keys(SCENARIOS).join(', ')}`);
    process.exitCode = 1;
    continue;
  }
  const state = computeMeasurementState(scenario.G, { asOfDate: scenario.asOfDate });
  console.log(`\n═══ ${scenario.id} — ${scenario.title} ═══`);
  console.log(JSON.stringify(state, null, 2));
}
