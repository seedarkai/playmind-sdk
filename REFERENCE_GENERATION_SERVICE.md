# Reference generation-to-play source

Entries: src/library/reference-generation-schema.ts and
src/library/reference-generation-service.ts. Explicit imports only. No server,
listener, worker, model, UI, coordinator route or production registration starts
on import or construction. Source is unbuilt/untested; debugging remains deferred.

## Concrete prepared path

Authenticated request -> admitted local inference callback -> bounded strict JSON
-> exact requested core/profile -> native definition/witness admission -> actual
warehouse/light-grid rule engine -> private reference session -> rule-derived view.

G02-02 and G02-04 use the previously authored concrete engine bindings. G02-01 and
G02-03 now use independent portable v2 reference kernels through four-core-reference.ts;
they are not claims of old native v1 parity. See FOUR_CORE_MIX.md. No core substitution,
fallback puzzle, fake success, output repair, keyword game selector, remote code
execution, tool loop or automatic model retry is included.

Request fields are exactly schema=playmind-reference-generation-request-v1,
requestId, coreId, text and seed. The host must choose the core; free-text core
selection remains the separate natural-language planner's responsibility. This
does not yet mount or replace that planner or the full-library coordinator.

The provider adapter must return a raw JSON string with schema, coreId and
definition only. The inference request includes an exact JSON schema, fixed rule
instructions and user preferences as a separate text/seed object. Model output
does not select account rights, rewards, budgets outside native bounds or UI code.
Definitions rejected by the real engine/witness compiler do not open a session.

## Host integrations, not fake defaults

createReferenceGenerationService requires Web Crypto, a configured local model
artifact identity, actual authorization, actual local worker/artifact admission
and an inference callback. No provider/model/token/endpoint defaults exist.
Model identity is checked by the host admission callback before and after the
inference callback; configuration labels alone do not prove which worker ran.
A concrete Ollama adapter and explicit combined factory are prepared in
src/library/reference-ollama-provider.ts; see REFERENCE_OLLAMA_PROVIDER.md.
Actual worker configuration/local-only admission and account integration remain
host responsibilities. No model endpoint was queried here.

Authorization is checked before inference, after inference and again before
opening the generated session. The same user/authVersion must remain active.
Subsequent reads/actions/pause/restart/close consult current host authorization.
Actor credentials never enter model prompts or session replies. The host must
also implement authoritative entitlements, distributed rate limiting and abuse
control; this in-process service is not a production authentication boundary.

## Session UX prepared in source

generate returns a session ID, supported core, expiry and rule-derived snapshot,
not a raw mutable port or solution witness. dispatch exposes accepted input and
terminal event results. pause uses real engine lifecycle operations. restart
reopens the same validated definition in a NEW session without another model
inference, preserves the original expiry, and invalidates the prior session.
close/dispose free reference sessions. This is not a mounted touch/rendering UI.

Sessions expire after ten minutes; there are at most 32 retained sessions.
Generation uses a process-local busy guard set before the first await, including
authentication. Session operations similarly lock before authorization awaits.
Generation request IDs are one-attempt per user/authVersion for ten minutes,
with at most 128 retained attempts. Commands are one-attempt per session with
a 512-ID cap. Failure/cancellation is NOT an invitation to blindly retry the same
ID. These limits provide neither distributed idempotency nor durable recovery.

Output strings are capped at 16KiB after the inference callback resolves; the
host adapter must bound its actual response stream/token budget before that.
A cooperative 90-second AbortSignal is passed through host operations. A hung
callback cannot be forcibly stopped by this code; it must enforce its own time
limits. Abort does not prove remote/GPU execution stopped. A generation lock can
remain occupied if an adapter ignores cancellation and never resolves.

## Commercial boundaries and remaining work

Memory/session changes are not reward, payment, wallet, inventory or database
transactions. Account checks are current snapshots, not cross-service atomic
commits. Side-effecting production operations still need final transactional
authorization and durable idempotency. Worker trust, TLS, secret handling and
authoritative ownership remain host responsibilities. Capacity/expiry/errors
must not be represented as a game loss or awarded victory.

This service does not grant native APK admission or remove economic-Mix blocking.
It does not implement the full-library Mix model-output contract, proprietary
trained weights, a mounted API or 240 complete mechanisms. No package barrel,
formal App, TikTok review, control center or production configuration was changed.
Pending: remaining concrete core bindings, actual local-model/auth/HTTP assembly,
full coordinator/Mix/native UI integration, followed by deferred builds/tests,
security checks, model evaluation and release acceptance. Commercial readiness
remains false; there is no background worker started by this source stage.
