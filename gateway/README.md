# Hekima Studio Gateway

Cloudflare Worker adapter between NLA Studio and DeepSeek.

## Required configuration
- Worker secret `DEEPSEEK_API_KEY`
- Worker secret `TURNSTILE_SECRET_KEY`
- Worker variable `ALLOWED_ORIGIN=https://nexaluminaalliance-oss.github.io`
- Optional `DEEPSEEK_MODEL` (defaults to `deepseek-chat`)

The Worker fails closed with HTTP 503 until both secrets are configured. Never put either secret in Studio JavaScript, GitHub, a public issue, or this file.

## Challenge protection
The Worker requires a valid Cloudflare Turnstile token on every request and verifies it server-side. Studio must render a Turnstile widget using its public site key and submit the resulting token as `turnstile_token`. The site key is public; the secret key remains a Worker secret. Configure the Turnstile widget's allowed hostname for the GitHub Pages hostname.

## Limits and safeguards
- Exact Origin allowlist (defence in depth, not authentication).
- Turnstile server-side verification; fail closed.
- 16 KiB request-body limit and 12,000-character brief limit.
- 25-second upstream timeout.
- 1,200-token response cap.
- No-store responses; provider key remains server-side.

Turnstile is an abuse barrier, not per-user identity or a spending guarantee. Before production use, add Cloudflare rate limiting/WAF rules and billing alerts or provider-side spending controls. Do not describe this endpoint as production-hardened until those account-level controls and end-to-end tests are complete.

## Deploy
1. Create a Worker from `worker.js`.
2. Add the two secrets in Cloudflare Worker settings; never paste them into chat or commit them.
3. Set `ALLOWED_ORIGIN` to the GitHub Pages origin above.
4. Create a Turnstile widget allowing the GitHub Pages hostname; configure the site key in Studio and the secret key in the Worker.
5. Deploy, then test invalid origin, missing challenge, invalid challenge, oversized request, provider error, and a low-cost valid request.
6. Record actual provider usage. Do not expose the endpoint in Studio until those checks pass.

## Request
POST JSON:
`{ "schema":"nla-hekima-studio-request.v1", "task":"scene_breakdown|dialogue|continuity|visual_brief", "brief":"...", "context":{}, "constraints":[], "turnstile_token":"..." }`

The model is an inference provider, not Hekima's identity or governance layer.