# Gnoti

Gnoti is a personal coaching system organized around one question: **"Is what I'm doing getting me where I want to go?"**

## Core principle: deterministic state, AI narration only

- Deterministic algorithms compute state (trends, compliance, deltas, progress toward goals). This logic must be plain, testable code — not an LLM call.
- AI's only job is to interpret and narrate already-computed state. It explains and contextualizes; it does not calculate.
- Do not let the AI infer trajectory directly from raw logs when a deterministic field should exist instead. If a prompt is asking the model to eyeball a trend across log history, that trend should be computed in code first and passed in as a value.

## Code style

- Prefer small, auditable functions over large ones. Each piece of derived state should be traceable to a specific function with a clear input/output.
- Add tests for measurement/state logic — anything that computes derived values from logs or produces the state fed to the AI should have test coverage.

## Product constraints

- Keep daily user input lightweight. Logging should stay fast and low-friction.
- Do not introduce large tracking burdens (new required fields, extra steps, additional screens) unless explicitly requested.
- Preserve existing behavior unless a task specifically asks to change it. Don't refactor, restructure, or "improve" working code as a side effect of an unrelated task.
