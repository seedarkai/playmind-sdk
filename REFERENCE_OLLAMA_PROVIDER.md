# Explicit local Ollama reference entry

Entry: src/library/local-reference-entry.ts. Source prepared only: no build,
test, model discovery request, inference, model loading, GPU work, service startup
or production route activation occurred. No actual model name or hash was chosen.

createOllamaReferenceGenerationService combines the real Ollama Fetch adapter
with the reference generation/session service and existing warehouse/light-grid
bindings. Required host options: explicit baseUrl, model identity, Fetch, Web
Crypto, current-account authorization and trusted local-execution admission.
No inference callback stub is needed for this Ollama assembly. HTTP transport,
account integration, UI mounting and actual worker scheduling remain host work.

Only HTTP origins on numeric 127.0.0.1 or [::1] are accepted. No DNS, remote IP,
credential-bearing URL, path/query, redirects, cookies, alternate endpoint,
automatic retry, cloud fallback, pull/download, tool dispatch or daemon start
is implemented. Loopback does NOT prove a daemon cannot proxy remote inference.
assertLocalExecution must independently establish the worker's local-only/cloud
disablement and scheduling policy. A trivial true callback is not validation.

The configured artifactSha256 is the Ollama /api/tags model digest (model/manifest
identity), not automatically the checksum of one GGUF weight file. The exact
configured model name and digest must match one installed-model entry, checked
through admission before and after inference by the generation service. These
metadata checks do not cryptographically attest the running worker, active
weights, GPU assignment, 4070 placement or absence of internal proxies. A tag
changing during a request is rejected; no alias or model substitute is selected.

The chat request uses stream:false and the fixed output JSON schema in format,
with separate system instructions and serialized user preferences. Context and
prediction limits are explicit, and content is revalidated by the real schema/
native witness path after the model responds. JSON format is not semantic or
game-quality proof. No thinking-option assumption is made about the chosen model;
unsupported configuration or nonterminal/tool/truncated output is rejected.

Response bytes are bounded while reading, UTF-8 decoding is strict, metadata and
inference have separate cooperative deadlines, cancellation is propagated and
errors are sanitized. This cannot forcibly stop an Ollama GPU task after HTTP
abort. Inference can load an already-installed model when explicitly invoked;
it was NOT invoked here. The adapter does not change worker keep-alive or unload
other models. The host must reserve approved hardware before activation.

The actual account adapter, local-only admission evidence, configured model
identity, full-library coordinator/Mix assembly and device/native UI remain
pending. Four-core and seven-topology reference source assembly is now in
FOUR_CORE_MIX.md; original native/full-library production assembly is not claimed. Commercial
readiness remains false. Existing private licensing and release restrictions
are unchanged; no publication was performed.

Official API references consulted for source preparation:

- https://docs.ollama.com/api/chat
- https://docs.ollama.com/api/tags
- https://docs.ollama.com/capabilities/structured-outputs
