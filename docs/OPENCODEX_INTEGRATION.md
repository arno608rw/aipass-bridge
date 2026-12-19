# OpenCodex on macOS

Use Node 24.15.0 and OpenCodex 2.100.28. Run these commands in a private zsh session from the repository root. Keep this session for the checks below.

```sh
npm ci --ignore-scripts --omit=dev
export AIPASS_CUSTOM_MODE=1 AIPASS_HOST=127.0.0.1 AIPASS_PORT=8787
export AIPASS_API_KEY="$(openssl rand -hex 32)"
export AIPASS_EXTENSION_KEY="$(openssl rand -hex 32)"
node aipass-bridge/bridge/server.mjs &
bridge_pid=$!
curl -fsS http://127.0.0.1:8787/health
```

In Chrome, open `chrome://extensions`, enable Developer mode and load unpacked `aipass-bridge/extension`. Reload the extension if already installed. Open the AiPASS chat in one tab, sign in normally and reload that tab. Set the extension popup's Advanced URL to `http://127.0.0.1:8787`. Put the extension key in **Custom extension key**, then **Save & reconnect**. Chrome clears it on browser exit. The popup's legacy model and quota controls do not configure this mode.

If using the clipboard, disable clipboard history and Universal Clipboard first. Copy the extension key locally with `printf %s "$AIPASS_EXTENSION_KEY" | pbcopy` and clear it after pasting with `pbcopy < /dev/null`.

```sh
curl -fsS http://127.0.0.1:8787/ready
node -e 'fetch("http://127.0.0.1:8787/v1/models",{headers:{Authorization:"Bearer "+process.env.AIPASS_API_KEY}}).then(async r=>{if(!r.ok)throw Error(String(r.status));console.log((await r.json()).data.map(m=>m.id))})'
```

## Independent provider

[provider.example.json](provider.example.json) is a fragment. In a separate test profile, add only the new `aipass-custom` provider via OpenCodex provider setup. Do not replace the providers map. Replace the two literal placeholders locally with the bridge API key and one discovered chat model ID. The model ID goes on the wire unchanged. The bridge also accepts a leading `aipass/`. Keep the production profile and its default provider unchanged. Select this provider and model explicitly for a test turn. The adapter translates to Chat Completions internally.

## Evidence collection

The first two commands below use no live account. The adapter smoke test uses the package's own Bun runtime. Adjust OCX_DIR for non-npm installations.

```sh
npm test
export OCX_DIR="$(npm root -g)/@bitkyc08/opencodex"
"$OCX_DIR/node_modules/.bin/bun" scripts/test-opencodex.mjs "$OCX_DIR"
```

The next test spends real account quota. Use only an authorized model with available quota. It sends synthetic prompts, exercises text and tool calls, then uses a fixed sandbox with at most eight agent turns. Stop on a rate limit. Record the model, counts and failures without copying transcripts or secrets.

```sh
export AIPASS_TEST_MODEL='<DISCOVERED_CHAT_MODEL_ID>'
"$OCX_DIR/node_modules/.bin/bun" scripts/live-opencodex.mjs "$OCX_DIR"
```

To stop, in the same shell run

```sh
kill -TERM "$bridge_pid"
wait "$bridge_pid"
unset AIPASS_API_KEY AIPASS_EXTENSION_KEY AIPASS_CUSTOM_MODE AIPASS_TEST_MODEL
```

## Troubleshooting

- Connection refused. Check the process and `lsof -nP -iTCP:8787 -sTCP:LISTEN`. Do not stop unrelated processes.
- 401. Match the API key to the provider and the extension key to the popup. Re-enter the latter after restarting Chrome.
- 503. Check one connected extension, the signed-in tab and model loader. Readiness measures transport only.
- 400. Check draft-07 schemas and compact the transcript on the client. Keep complete tool call and result pairs.
- 409 or 429. Inspect the previous turn before retrying. Respect Retry-After and provider quota. A disconnect does not prove the request was free.
- 502 or SSE error. Inspect the client error type. A model may fail the JSON protocol. Never automatically replay a billed turn.
