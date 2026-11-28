# Four-core generation and seven-topology reference Mix

Status: source integration only. Not built, tested, model-run, deployed or
commercially accepted. All new kernels, bindings and async paths need deferred
type checks, conformance tests and execution tests before any runtime use.

## Explicit entry and actual source chain

Combined server factory: createPlayMindReferenceApplication, implemented in
src/library/reference-application.ts, creates the single/Mix services and JSON
handler with ONE shared Ollama provider/inference busy guard. It returns handle
and dispose, not a listener. The guard is process-local, not a cluster scheduler
or reservation against other production workers. Required host policies remain
explicit constructor inputs; no model, endpoint, actor or secret default exists.

Import src/library/local-reference-entry.ts. The original package barrel and
production/full-library/native coordinator are NOT auto-registered.

Single board: createOllamaReferenceGenerationService -> fixed per-core output
schema -> compileFourCoreReferenceDefinition -> actual four-core reference port
-> authenticated snapshot/actions/pause/restart/close.

Mix: createOllamaReferenceMixGenerationService -> exact requested core set and
topology -> structured model plan -> validate every definition/witness and
world-level rule -> createReferenceMixSession -> authenticated Mix operations
-> rule-derived multi-part snapshots and controls.

No model endpoint is contacted on import or construction. Actual account,
local-only worker admission, model name/digest, role/region policy, HTTP transport
and rendering remain explicit host integrations. Nothing is started in this stage.

## Four executable source profiles, not native parity

- G02-02 warehouse and G02-04 light grid retain the existing reference rule
  bindings and witness admission from playable-reference-ports.ts.
- G02-01 adds an INDEPENDENT portable sliding reference kernel with profile
  playmind-sliding-reference-layout-v2. It does not call or modify the earlier
  PlayMindSlidingSession or Android implementation. Its 4x4 layouts include a
  legal solution witness. Target orders are ascending, row-snake or clockwise
  spiral; directions move the empty cell left/right/up/down. Undo depth is 64.
- G02-03 adds an INDEPENDENT portable mine reference kernel with profile
  playmind-mine-reference-layout-v2. It does not call or modify the earlier
  mine-signal session or native implementation. Shapes/mines are 5x5/4, 5x6/5,
  6x6/7, 6x7/9. Only the first actual reveal is protected by deterministic
  int32-seeded relocation. Flags do not consume reveal moves; zero cells flood.

The v2 profile names deliberately do NOT claim compatibility or equivalent
trajectories with the old v1 native profiles. Existing App rules are untouched.
Native parity/APK admission and direct bindings to the old two session classes
remain unestablished. Catalogue addresses are not proof of 240 complete games.

Mine compilation uses private perfect-information reveal witnesses to establish
a legal winning execution, NOT that the puzzle is logically solvable without
guessing. Public active-play views hide the original mask, seed, solution and
unrevealed clues. A per-binding keyed integrity commitment lets rollback compare
hidden state without publishing an unkeyed small-board brute-force oracle. The
key is reference-session memory, not account authentication or anti-cheat proof.
No witness or private plan is returned by the hosted generation services.

## Mix plan and concrete semantics

A plan has exactly schema=playmind-reference-mix-v1, topology, parts, order,
economy, roles and regions. There are two or three distinct requested core IDs,
one definition per core, unique short part IDs and an exact order permutation.
Every part is compiled by the real reference compiler. No arbitrary code/UI,
role grants, resource API, fallback puzzle or silently repaired output is allowed.

- sequential: one active part; victory activates the next automatically.
- layered: all independent parts active; commands target a named part. All must
  win. This is multi-board layering, not merged geometry or shared cell rules.
- embedded: enter the next unopened child, pausing its parent. Winning a child
  pops back to the parent. A won parent may still enter remaining children.
- economic: winning yields bounded world tokens ONCE; explicit unlock pays the
  next part's costs ONCE and actually controls access to that part. Admission
  simulates the prescribed order to reject unaffordable plans. This is real
  stage-access economy, not native inventory, wallet or per-core rule mutation.
- roles: each part requires a role from the trusted host's admitted role list;
  every play checks the actor's current host-supplied roles. Hosted sessions have
  one owner; this does not implement network multiplayer/co-op authority.
- spatial: each part maps to a distinct admitted region; play requires the
  host's current trusted region. This is region-gated board execution, not
  continuous 3D collision, geometry merging or client-asserted location.
- meta: chapter order with explicit advance after victory, unlike automatic
  sequential progression. Completed chapter state remains in the session.

Global pause preserves topology activation. A lost part loses the reference Mix;
all parts won wins it. Credits, unlocks, completed sets and child states are
checkpointed together; failed commands restore the whole reference transaction.
Replay divergence closes the session rather than continuing a partial state.
Direct child resource receive remains blocked; world token access gates do not
pretend to add a native resource mechanic. Terminal events are not rewards.

## Hosted generation/session operations

Mix request fields are exactly schema=playmind-reference-mix-request-v1,
requestId, coreIds, topology, text and seed. The host/planner selects allowed
cores/topology; this service does not keyword-infer or silently change them.
Single-board requests retain their existing request contract, now with four
supported source profiles. Ollama uses the actual generated schema in format.

admitMixAccess must supply authoritative current role IDs, allowed region IDs
and current region. The player/model cannot self-assert them. Account identity,
authVersion and Mix admission are checked around inference and before opening
a session. Later operations repeat authorization/access checks; changed role/
region admission invalidates the session. Current position may change normally.

Sessions/attempts/command IDs are bounded volatile process-local data, not durable
or distributed idempotency. Restart rebuilds the same validated plan WITHOUT
new inference, invalidates the old session and preserves the original expiry.
Model output, actor credentials, witnesses and hidden layouts are not included
in client replies. Model cancellation remains cooperative, not worker-stop proof.

## Still not a commercial release

No native APK capability snapshot/digest or proof is invented. No account/DB
adapter, actual worker policy, GPU placement, route, renderer or touch UI is
mounted. Full original 240-core/native coordinator integration is not replaced
by this explicit four-core reference entry. Third-party model rights, license
policy, real performance, security, model quality and release acceptance remain
separate gates. Builds/tests/model execution stay deferred by the user's choice.

User-approved correction: maxCommands now forwards through the four-core
factory to legacy and portable reference sessions. Source corrected, unvalidated.

## Optional JSON and actual Canvas interaction source

Server entry also exports createReferenceGenerationHttpHandler. It routes an
exact JSON target=single/mix and operation=generate/snapshot/dispatch/pause/
restart/close to the matching service, never taking actor/role/region from the
JSON body. Required host admission/authentication runs before service calls.
Success/error responses remain JSON envelopes; requests/responses are bounded.
The handler is NOT mounted and TLS/proxy/rate-limit/account integration is still
the host's responsibility. No permissive CORS policy or cookie auth is added.

Browser-only entry: src/library/reference-canvas-entry.ts. It imports no Node,
model or server modules. createReferenceCanvasTransport supplies bounded
authenticated JSON fetch; mountReferenceCanvasClient draws real board hit areas,
warehouse direction/undo controls, slide tap/undo, light-grid taps, mine reveal/
flag mode and Mix enter/advance/unlock, pause/resume/restart controls. The host
can call transport.generate, mount with its reply and supply transport.send.
No HTML/app/TikTok route is automatically created or opened.

Canvas pointer input shares drawing/hit coordinates, suppresses drag taps,
blocks input while a request is pending and ignores stale replies after replacing
the session or disposing. Too-small windows show a warning and disable input
without deleting the server session. This is browser pointer/Canvas source,
not verified Android/TikTok UI, accessibility acceptance or measured layout QA.

Both application transports require HTTPS by default. An explicit numeric-
loopback HTTP development opt-in exists; it is not a production release setting.
Client bearer credentials come from a host callback and are not persisted or
logged by the adapter. Cancellation is cooperative; late delivery failures can
leave a short-lived server session until expiry. There is no automatic retry,
distributed request recovery or guarantee that cancellation stops a worker.
