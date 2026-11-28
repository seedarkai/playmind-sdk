# Seedark PlayMind SDK

**0.1.0-preview.1 — experimental source preview.** [简体中文](README.zh-CN.md)

PlayMind connects structured gameplay definitions to explicit rule engines, UI projections and optional local-model adapters. The SDK contains source for gameplay execution and integration. No trained PlayMind weights, generated media or hosted account service is included.

## Current release status

This source-only preview is distributed under the [Seedark PlayMind SDK Community License](LICENSE). Package metadata remains private solely to prevent accidental npm publication. Obtain the complete repository or the source ZIP from the GitHub release. This is not an npm release.

The expanded source tree has **not been compiled, tested or exercised with a real model**. Two reference examples passed in an earlier candidate tree; those results do not validate this tree. See PUBLIC_STATUS.json. Source availability must not be interpreted as production acceptance.

## Scope

| Area | Included source | Verification boundary |
| --- | --- | --- |
| Definitions | Capability-bound JSON, compiler, variables/rules, objectives/failure and UI projection | A compiler acceptance is not proof of solvability or host authorization |
| Four reference cores | Warehouse push, light grid, sliding puzzle and Mine Signal | Latest complete chain unverified; sliding/mine portable v2 profiles do not establish Android/native parity |
| Mix | Sequential, layered, embedded, economic, roles, spatial and meta | Source only; roles are host-granted and spatial is region-gated, not continuous 3D or network multiplayer |
| Browser | Optional Canvas pointer controls and authenticated JSON transport | No listener, page or UI mounts on import; no accessibility/device/performance acceptance claimed |
| Local model | Explicit loopback Ollama adapters with pinned artifact and host admission | No model selected, bundled, trained or started |
| Library | Original 20-family/240-core design catalogue and planning utilities | 240 entries do not mean 240 executable games |
| Film | Presentation contracts and host-admitted binding sidecar | Experimental; no renderer, video assets or verified camera alignment |

## Get and build the source

Requirements: Node.js 22 or newer and npm. Obtain this repository/archive and, from its root, run the following commands yourself:

```sh
npm ci
npm run build
npm test
npm run demo
```

These are reproduction instructions, not commands certified as passing in this preview. No precompiled dist directory is shipped. The demo uses hand-authored warehouse/light-grid fixtures and procedural boards, not neural generation. No command above requires a GPU or calls a model.

## Entry points after a successful build

- Core: dist/index.js; public package path @seedark/playmind-sdk.
- Opt-in reference server: dist/library/local-reference-entry.js; package subpath @seedark/playmind-sdk/reference/server.
- Browser bundler entry: dist/library/reference-canvas-entry.js; package subpath @seedark/playmind-sdk/reference/browser. Bundle this CommonJS output with your browser toolchain; do not load it as a direct script tag.

For an uninstalled source checkout, import the relative dist path. Named package imports require a locally installed package or workspace link; no public npm package is claimed.

createPlayMindReferenceApplication requires real host authentication, request admission, current role/region policy, cryptography, model identity and inference resource admission. It returns a handler and dispose method, never a network listener. createReferenceCanvasTransport and mountReferenceCanvasClient remain opt-in. See API.md and FOUR_CORE_MIX.md.

## Licensing and contact

Under [LICENSE](LICENSE), use, modification and redistribution, including commercial use, are permitted subject to its terms. A licensee whose total gross revenue strictly exceeds USD 1,000,000 over the preceding consecutive twelve months must contact Seedark and enter good-faith commercial negotiations. Permission continues while the contact and negotiation requirements are met. No automatic fee, royalty or predetermined negotiation outcome is imposed. Read the complete license for notices, recipients, contact timing and other terms.

A revenue-restricted community license is **source-available**, not an OSI-approved open-source license. Third-party components retain their own licenses. Public contact: hello@seedark.ai. Copyright 2026 SEEDARK LIMITED.
