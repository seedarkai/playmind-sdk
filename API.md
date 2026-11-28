# Integration entries

This document describes source interfaces, not observed successful execution.

## Core

The root export preserves the candidate compiler, UI projection, four legacy reference modules, catalogue and planning/coordinator interfaces. Host capabilities are authoritative; neither model JSON nor integrity digests grant permission. Runtime profile/version differences must remain visible.

## Reference server

Import src/library/local-reference-entry.ts in TypeScript, or dist/library/local-reference-entry.js after building. createPlayMindReferenceApplication assembles one shared model provider, single and Mix generation services, and a JSON handler. It does not create a listener, select a model or configure credentials.

Other named exports include compileFourCoreReferenceDefinition, createFourCoreReferenceSession, createReferenceMixSession, createReferenceGenerationHttpHandler and createReferenceOllamaProvider. Read FOUR_CORE_MIX.md before supplying host authorization/admission implementations. Tests use mocks; do not copy permissive test callbacks into a service.

## Browser

src/library/reference-canvas-entry.ts exports createReferenceCanvasTransport and mountReferenceCanvasClient. This entry imports no server/model/crypto implementation. A host supplies the canvas, initial authenticated reply, command-ID generator and send callback. Token supply is a host callback and must not be embedded in a shared page. The UI does not install itself.

## Experimental film presentation

The presentation adapter materializes a host-policy-bound sidecar. AssetsLoaded, spatialAlignmentVerified and gameplayExecuted remain false. A video URL or hash is not proof of a loaded asset, trusted geometry or successful interaction. No cinematic renderer is part of this SDK.
