# Acceptance evidence

2026-12-19 · macOS arm64 · Node 24.15.0 · OpenCodex 2.100.28 · code through f0dd1b2

Recovery baseline 158/158. The final local command `node scripts/test.mjs --test-timeout=20000` passed 163 tests, with zero failures, skips or cancellations. This includes the 148 upstream cases and 15 custom cases. An intermediate full run stalled on legacy SSE error handling. Restoring its error type resolved the regression. The suite passed again with custom settings in the parent environment.

The installed OpenCodex package's bundled Bun ran `scripts/test-opencodex.mjs`. Its actual provider schema accepted the example. Its request builder and response parsers handled all four combinations of text or tool calls and JSON or SSE. The extension and model were simulated. System Bun 1.2.7 lacked the required zlib export.

| Gate | Observed evidence | Outstanding evidence |
| --- | --- | --- |
| G1 Model discovery | HTTP list and disconnected 503 | Signed-in loader and model availability |
| G2 Chat and streaming | First delta before completion, JSON, SSE termination, estimated usage | Live text and stream |
| G3 Context | Ordered roles, Unicode, oversize rejection, complete history | Live instruction adherence |
| G4 Single tool | Required and named policy, malformed output rejection, indexed delta | Live accuracy |
| G5 Parallel tools | Distinct IDs, schema checks, parallel limits | Real model parallel selection |
| G6 Agent loop | Correlated tool results and four adapter turns | Autonomous model decisions |
| G7 OpenCodex | Installed adapter and provider schema | Live provider and full client turn |
| G8 Coding task | Real temporary add.mjs read, failing node test, restricted expression edit, passing rerun and cleanup | Live agent must choose the actions |
| G9 Authentication and isolation | Separate keys, origin rejection, temporary sessions, pinned chat ignored, queued cancellation | Chrome pairing and live leakage checks |
| G10 Stability | Full local tests, timeout, queue overflow, 429 cooldown, duplicate key, 20 consecutive requests, SIGTERM | Live stability |

[GitHub Actions run 50497207506](https://github.com/arno608rw/aipass-bridge/actions/runs/50497207506) passed all seven jobs on af8af0d. Ubuntu and Windows each ran Node 20, 22 and 24. The deployment script syntax job also passed. GitHub issued an action runtime deprecation warning for checkout and setup-node v4.

Live evidence is absent. A local bridge on port 8787 saw zero attached extensions after 35 seconds before transport hardening. No live model was selected. No accuracy percentage is available. The live runner in the [setup guide](OPENCODEX_INTEGRATION.md) covers a subset of acceptance. Also verify the full OpenCodex client, concurrent agents with different synthetic canaries and sustained operation within the account's limits. Do not release until all gates are evidenced.
