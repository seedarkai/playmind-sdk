# Concrete playable reference ports

Latest unified source is documented in FOUR_CORE_MIX.md. This file describes
the retained warehouse/light-grid wrapper; earlier remaining-core statements
are superseded by the independent portable v2 kernels, not native parity claims.

Status: source prepared, not compiled, not tested, not deployed or admitted to
the production App. Latest user decision: continue source only; debugging stays
deferred. This stage does not establish a commercial release or trained weights.

Source entry: src/library/playable-reference-ports.ts. Import explicitly; no
package-barrel change, production registration or automatic service startup.

## Concrete coverage

- G02-02 warehouse: uses createWarehouseRun, applyWarehouseAction and
  describeWarehouseRun from the existing reference engine.
- G02-04 light grid: uses parseLightGridLayout, solveLightGrid,
  createLightGridRun and applyLightGridAction from the existing reference engine.

These are actual engine bindings, not host-supplied success stubs. API work used
the existing historical dist declarations/implementations as bounded source
references, not as current validation evidence. Current source compatibility
still needs the deferred build. Sliding puzzle and mine-signal concrete bindings
are not supplied here. The 240-entry catalogue is not 240 bound mechanisms.

## Entry contract

compilePlayableReferenceDefinition(coreId, unknownDefinition) accepts only a
supported core and a plain exact object containing profile, rows and moveBudget.
The native validators remain authoritative for board shape and semantics. No
arbitrary code, callbacks, dynamic UI bindings or silent definition repair is
accepted. The reference compiler is not a compiler for all gameplay definitions.

Warehouse admission runs a bounded breadth-first walk/push search using the real
transition function. It rejects exhausted or search-limited definitions and
replays the discovered solution with the real initial run before returning it.
The queue limit is 20,000 states; hitting it is conservative rejection, not proof
of unsolvability. Search does not change budget, collision, crate or undo rules.

Light-grid admission uses the existing GF(2) solution and replays its taps through
the real transition function, requiring victory within the declared budget.
Neither solver implies semantic novelty, optimal difficulty, player enjoyment,
performance validation or proof for other mechanisms.

createPlayableReferenceSession({coreId, definition, sessionId, maxCommands?})
returns {compiled, port}. Compilation/search happen only when explicitly called.
The compiled artifact contains a solution witness; keep it in trusted planning/
evaluation code, not an untrusted competitive client or reward request.

Warehouse action JSON is one of the strings up, down, left, right, undo. Light
grid action JSON is exactly {kind: 'tap', row: integer, column: integer}, with
coordinates in range. Restart is a host-created new session; pause and resume
use port.pause(boolean). UI descriptors expose this distinction. This module
does not mount a Canvas, native touch view or production route.

## Mix, rollback and scope

The bindings feed the previously prepared synchronous reference-session adapter.
They include complete reference run data needed to detect deterministic replay
divergence, including warehouse undo history. Fresh wrappers reconstruct the
same immutable layout; no time/random input or external mutation is introduced.
Native run snapshots are translated to JSON views and rule-derived UI descriptors.

Existing journal/JSON/command capacities still apply. Exceeding a capacity is a
reference execution limit, not a newly generated loss rule. A host must surface
that error separately and never issue victory/rewards for interrupted execution.
Bindings do not raise limits automatically or make long runs unbounded.

Resource receive remains blocked. Do not enable economic Mix, resource transfer,
multiplayer, geometry merging or native APK admission based on these bindings.
No APK hashes, capability snapshots or compiler/action/rule/UI/outcome digests
were fabricated. The existing server auth/coordinator admission remains separate.

The optional session witness and terminal event are not account authorization,
cloud progress, anti-cheat attestation or settlement receipts. No wallets,
inventory, payments, persistent storage, account records or GPU services are used.
The light-grid source imports its existing Node crypto dependency, so this is a
server/reference target, not a new browser/TikTok client bundle.

## Commercial work still pending

Bind sliding puzzle and mine signal; explicitly wire appropriate reference Mix
topologies and model output contracts; implement the actual native action/rule/
UI/outcome path; validate local inference; complete isolated builds and tests,
security and release acceptance when the user resumes them. License/revenue,
distribution and production approvals remain separate and unchanged.
