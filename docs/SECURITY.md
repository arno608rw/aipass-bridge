# Custom mode security

Keep the server on loopback. Do not proxy it publicly. Use distinct random API and extension keys. If AIPASS_EXTENSION_KEY is omitted, the extension shares the API key. The extension binds its session-only key to the exact loopback URL and rejects redirects. Clear it by saving a blank key. Rotate both keys after exposure. Do not store real keys in this checkout.

Host is restricted to loopback. Browser requests require an explicit matching AIPASS_CORS_ORIGIN or the Chrome extension transport origin. Keep CORS disabled. The original SSRF checks remain in the original mode. Custom messages reject non-text parts. Custom logs contain event type, HTTP status and counts only. Health exposes process activity.

Use trusted clients and trusted schemas. Arbitrary schema patterns can consume CPU. The bridge cannot authenticate the truth of user or tool text. Approve tool operations in the coding client and validate inputs there. Never include secrets in prompts. Temporary chats still send data to the service.

Send an Idempotency-Key of 1–128 printable non-space ASCII characters for duplicate protection. The process reserves it during dispatch and for five minutes afterward, up to 1024 keys. Restart clears this memory. Unkeyed requests cannot be deduplicated. Upstream 429 triggers a 60 second cooldown. Never retry uncertain submitted work automatically. Respect longer service limits.

See the repository [security policy](../SECURITY.md) for reporting.
