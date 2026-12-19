# Custom Edition development status

- Recovery on custom/opencodex-compat from 730e2ca. Baseline 158/158 including 148 upstream tests. Reviewed the superseded local patch and left it unexecuted. MIT retained.
- API and context milestone. Chat Completions only, estimated usage, client-managed compaction, strict tool envelopes, draft-07 argument validation via Ajv. Test labels follow the mission gates. Live acceptance pending.
- Reliability milestone. 14/14 focused tests passed. Queue, cancellation, readiness, cooldown, origin checks, duplicate control and graceful draining added. Live probe on 8787 saw zero extensions after 35 seconds.
- Integration milestone. OpenCodex 2.100.28 adapter passed four synthetic cases plus read, failing test, edit and passing test in a disposable sandbox. Model decisions were scripted. Live runner is separate.
- Transport hardening. Extension authentication is mandatory in custom mode. Chrome session storage is bound to the saved loopback URL. Live discovery excludes fallback models. Focused suite 15/15 including queue saturation, timeout recovery, 20 sequential turns and SIGTERM.
- Regression correction. Restored legacy SSE error type after full suite exposed a stalled stream. Rerun 163/163 passed. Installed providerConfigSchema accepted docs/provider.example.json and adapter sandbox passed.
- CI milestone. Install locked production dependencies for custom tests, include Node 24, and keep POSIX signal assertions specific to POSIX. Local full rerun 163/163 and adapter smoke succeeded. Remote matrix unverified.
- Test isolation. Mock entry points remove inherited AIPASS_ settings. Repeated 163/163 with custom mode set in the parent shell.
- Documentation milestone. Implementation through f0dd1b2 is a development snapshot. See TEST_REPORT.md for evidence. Superseded patch archived locally in Git metadata, excluded from publication.
- Resume with a paired Chrome extension, authorized signed-in tab, model and private shell settings per OPENCODEX_INTEGRATION.md. Run the live runner and record results, then verify the complete OpenCodex client, isolation and stability. No v1.0.0 until all gates pass.
- Remote verification. GitHub Actions 50497207506 passed 7/7 on af8af0d. No live acceptance claimed.
