# G02-01: existing-library sliding puzzle source integration

This mechanism is taken from the existing gameplay library, not an additional
catalogue label. Native source already has a 4x4 sliding engine with ascending,
snake and spiral targets. The new bounded profile reuses those three targets and
the native blank-movement convention: 0 left, 1 right, 2 up, 3 down.

## Added contracts and behavior

- Exact five-field layout: profile, patternMode, tiles, moveBudget, solution.
- All sixteen tiles must form the permutation 0..15; arbitrary sizes/rules/targets
  and extra fields are rejected. Budgets are integers 1..512.
- A legal, bounded witness must reach the selected target within budget without
  continuing after completion. Already-completed initial boards are rejected.
- Reference session implements adjacent tap, directional slide, hint, undo,
  pause/resume, restart, move-budget loss and victory-before-loss precedence.
- Reference UI is derived from the same snapshot, with legal cells, target,
  hint highlighting, move counters and outcomes. `examples/sliding-puzzle.html`
  is a desktop/touch-capable preview source, not a device acceptance result.
- Browser progress is untrusted local data. Restore validates the original layout
  and replays legal actions; it is not an account, integrity signature or reward receipt.
- Generator is procedural, not neural. It starts from a native target, shuffles
  by legal moves, then supplies a replayable inverse witness. Difficulty describes
  shuffle parameters, not measured solver difficulty or an optimal solution.

## Native sources

Within the formal project's `android/app/src/main/java/ai/seedark/app/native3d/`:

- Existing `SeedarkNativePuzzleEngine.java`: package-private validated import and
  target-copy helpers only; normal constructor/reset/move callers are unchanged.
- New `SeedarkNativePlayMindSlidingLayout.java`: exact data/witness validation.
- New `SeedarkNativePlayMindSlidingSession.java`: opt-in bounded Lab wrapper around
  that engine, with tap/direction, budget, hint, undo, pause and snapshot behavior.

No Activity, HTTP delivery handler, Lab capability snapshot, APK admission or model
generation service has been mounted to these classes. Native persistence is not
implemented by this wrapper. The TypeScript and Java paths have not been compared
by running the same vectors; native hint/history behavior must be validated too.

## Candidate usage after authorized compilation

```js
const { generatePlayMindSlidingLayout, PlayMindSlidingSession } = require('./dist/index.js');
const session = new PlayMindSlidingSession(generatePlayMindSlidingLayout('demo', 1));
session.dispatch({ type: 'tap', tileIndex: 14 });
const view = session.snapshot();
```

The import-free reference module's CommonJS build can be loaded by the isolated
HTML preview via its own exports object. No script loader or eval is used. The
preview needs the newly built `dist/playmind/sliding-puzzle-runtime.js`; this stage
has not built that file or started a preview server.

## Honest readiness

This stage adds a third reference mechanism at source level, not a third verified
game. The two earlier reference passes predate this addition. No new compilation,
tests, Java build, browser/device action, GPU call or actual model request was run.
Full-definition compiler profile support, trusted host actions/UI/outcome binding,
real-model generation, semantic variation, Mix execution and App admission remain
pending. The library reports this new source binding separately from the two
earlier reference aliases, and still denies execution of planning requests.

Private candidate, publication blocked, no rewards; the revenue policy remains
a draft commercial-negotiation condition, not a final public license.
