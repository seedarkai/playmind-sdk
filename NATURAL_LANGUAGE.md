# Natural language -> original library -> bounded generation

This source addition implements the selector in front of the optional whole-library
coordinator. It uses semantic model output, not a keyword-to-board fallback.

## Stages

1. `interpret({schema,requestId,text,randomSeed}, context, signal)` authenticates the
   caller, sends the original 240-core catalogue plus host capability descriptions
   to an explicitly configured model, and validates its structured interpretation.
2. Replies are `plan`, `clarify`, or `unsupported`. A plan selects one original core
   for Extend or two/three for Mix; unknown IDs, extra fields and inconsistent
   selections are rejected. Unclear intent returns a real clarification question.
3. A design with missing native ports remains a design with explicit blockers.
   It is not silently replaced with warehouse, light-grid or a generic runner.
4. `openPlan(planId, context, signal)` accepts only a server-held, actor-bound,
   unexpired plan. It rechecks capabilities and authorization, then calls the
   existing optional coordinator for full per-part definition compilation/opening.

Plans expire after ten minutes, have bounded process-local capacity, and open at
most once per stored plan. This is not durable idempotency across restarts. It
does not accept player-modified interpretations or expose model-supplied grants.
Cached interpretation replay is not current admission; opening always rechecks.

## Local Ollama transport

`createPlayMindOllamaLibraryIntentClient` requires explicit loopback /api/chat URL,
model name and SHA256, plus host admission before/after inference. It checks tags
before/after, bounds context/output/time/request/response, rejects redirects,
incomplete replies/tool calls/non-JSON, and performs no automatic repair, retry,
remote fallback, download or daemon startup. Construction does not call a model.

Structured output uses the catalogue-constrained response schema. This is not
proof that the semantic choice matches the player's meaning. GPU locality and
absence of server-side proxying remain host-admission responsibilities. A timed
out HTTP request also does not prove the backend inference worker stopped; no
global GPU lock or production reservation is implemented by this client.

## Formal source assembly

`app/seedark-core/playmind/library-natural-language-assembly.ts` uses the original
catalogue and explicit Ollama options. The caller must supply current capability
descriptions, authorization and the whole-library runtime coordinator. No default
model artifact, APK grant, native adapter or public endpoint is fabricated.

The model's difficulty/session/presentation preferences and original text are
carried as bounded structured intent to the next generation stage. The downstream
trusted compiler still decides whether those preferences can actually be honored.
The selector does not itself certify duration, difficulty, fixed-film alignment,
world persistence, mechanism novelty or arbitrary game creation.

## User intent versus implementation

For a request such as farming plus a restaurant using harvested ingredients, the
intended semantic selection is farming/cooking with economic-coupling. This is
prompt guidance, not an observed successful model run or a working farm/cafe Mix.
The SGMQ family-prior score remains separate from actual language model inference.

Text input is first. Speech transcription is not implemented here. There is no
automatic world-state mutation on interpretation and no rewards or public release.

## Deferred validation

User requested source preparation before scarce-hardware debugging. No model
calls, network health checks, builds, tests, browser/device work, APK, GPU/H3 or
service reload occurred. These modules have not been compiled. Per-core native
ports and complete-definition compiler coverage still need implementation.
Later acceptance needs fixed Chinese intent cases, clarification/unsupported and
prompt-injection cases, exact schema boundaries, stale capability/authorization
revocation, plan replay/expiry, model hash/abort behavior and actual native gameplay.
