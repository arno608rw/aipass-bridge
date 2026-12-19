# Custom Edition architecture

OpenCodex openai-chat adapter → loopback HTTP server → authenticated Chrome extension → signed-in AiPASS tab. Chrome owns the service session. The extension returns job deltas to the server. OpenCodex parses the SSE or JSON answer and controls all client tools.

Custom mode uses the existing Job, loader, timeout and cancellation paths. Each request creates a temporary chat without consulting or updating the shared conversation cache. The request contains its own complete transcript. The client is responsible for preserving history and compacting it. One turn runs at a time. Four more may wait in FIFO order for up to five seconds.

The custom context module serializes roles and definitions into one prompt. Ajv checks function arguments against the supplied schema. Tool responses are buffered until validated. The bridge emits call IDs and never runs the requested functions. The separate sandbox client exercises only fixed local operations.

Shutdown rejects new turns and drains the active turn while extension callbacks remain available. A 15 second deadline bounds shutdown. Retry delays of 100, 200 and 400 ms apply only while waiting for a transport before dispatch.
