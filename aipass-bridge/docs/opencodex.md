# OpenCodex Chat Completions

Start the extension as described in the bridge README. Supply a random, non-whitespace
`AIPASS_API_KEY` through the process environment. Keep it out of source control and logs.
Run `AIPASS_CUSTOM_MODE=1 npm run dev` from the repository root. The default mode is unchanged.

Use an independent OpenCodex provider with adapter `openai-chat`, base URL
`http://127.0.0.1:8787/v1`, key authentication and the same secret. Choose a chat model
from authenticated `GET /v1/models`. Send the entire history to `POST /v1/chat/completions`.
Each request creates a temporary conversation. A concurrent request receives HTTP 429.
The bridge never executes client functions. Validate their arguments against your schema
and authorize each action before executing it. Return results with the matching tool_call_id.

The bridge represents roles and tools as a JSON transcript in one upstream text message.
Instruction priority and function selection depend on the model. Tool responses are buffered
until complete JSON can be validated. Plain text streams immediately. Limits are 512 KiB
per request, 256 KiB per encoded prompt and 1 MiB of generated text. No multimodal inputs,
native Responses endpoint, token accounting or enforcement of sampling options.

Use only on a trusted local machine. API and administrative routes require a bearer key.
Health and status expose counts. The existing extension transport has no bearer authentication.
Other local processes could subscribe to jobs. Do not expose the port through a tunnel.

## Verification

Run `npm test` for the full regression suite. The local G1–G10 labels cover role order,
input limits, tool history, tool policy, authentication, isolation, text SSE, tool SSE,
cancellation and upstream errors with model discovery, respectively.

For an optional adapter smoke test, set OCX_DIR to the installed OpenCodex package root.
Run from the repository root with the Bun version bundled with OpenCodex.

```sh
"$OCX_DIR/node_modules/.bin/bun" scripts/test-opencodex.mjs "$OCX_DIR"
```

This uses the installed adapter's request builder and response parsers with a local bridge,
a random test key and a simulated extension. It leaves provider configuration untouched.
