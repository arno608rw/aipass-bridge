# API compatibility

| Endpoint | Custom behavior |
| --- | --- |
| GET /health and /status | Public process health and counts |
| GET /ready | 200 with one extension outside cooldown and shutdown, otherwise 503 |
| GET /v1/models | Bearer authentication, chat models from the extension loader, cached results possible |
| POST /v1/chat/completions | Bearer authentication, text JSON or SSE, one choice |
| /v1/responses | Unsupported. OpenCodex openai-chat uses Chat Completions |

System, developer, user, assistant and tool messages keep their order. Text arrays join with newlines. Roles are prompt instructions. Upstream role enforcement is unavailable. Limit the body to 512 KiB, the encoded transcript to 256 KiB and text output to 1 MiB. Oversize history requires client compaction. Model-specific context windows may be smaller.

Function calling is **emulated**. Supply up to 128 named functions with supported draft-07 object schemas. Unsupported keywords, formats or external references may be rejected. Choices include auto, none, required and a named function. Up to 16 calls can appear in one answer unless parallel_tool_calls is false. Each has a fresh ID and JSON string arguments. Send the assistant calls and corresponding tool_call_id results on the next turn. The bridge checks correspondence, not the provenance of caller-supplied results.

Plain text streams as received. With tools enabled, one validated indexed delta carries the calls, followed by finish_reason tool_calls. Streams end with [DONE]. JSON includes usage. Request stream_options.include_usage for a final usage frame with empty choices. Every count is estimated from UTF-8 bytes divided by four and rounded up per side. The usage.estimated flag is true. Upstream token counts and billing data are unavailable.

Errors use an error object. Before streaming, expect 400, 401, 403, 404, 405, 409, 429, 502 or 503. After headers, inspect SSE error frames even on HTTP 200. No native function execution, image input, sampling guarantees or exact token limits. Unknown optional generation fields can be ignored.
