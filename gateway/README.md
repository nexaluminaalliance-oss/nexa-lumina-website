# Hekima Studio Gateway (deployment template)

This Worker is a server-side adapter between the public NLA Studio and DeepSeek's OpenAI-compatible chat-completions endpoint.

## Security boundary
- The DeepSeek key is read only from the Worker secret `DEEPSEEK_API_KEY`.
- Never add the key to Studio JavaScript, GitHub, a public issue, or this file.
- Restrict browser calls to the Studio origin using `ALLOWED_ORIGIN`.
- No key is required to build or preview the Studio interface.
- The gateway is not Hekima activation. The model is an inference provider only; Hekima governance remains a separate canonical layer.

## Deploy later
1. Create a Cloudflare Worker from `worker.js`.
2. Set Worker secret `DEEPSEEK_API_KEY` using Cloudflare's secret interface.
3. Set `ALLOWED_ORIGIN` to `https://nexaluminaalliance-oss.github.io`.
4. Deploy and note the Worker HTTPS URL.
5. Add that URL as the Studio's public gateway endpoint only after CORS and provider tests pass.
6. Send a low-cost test request and inspect the usage returned by DeepSeek.

Do not deploy a production endpoint without considering abuse controls, per-user authentication, rate limits, request limits and spending caps. The current template is an integration scaffold, not a production-hardened public API.

## Request
POST JSON:
`{ "schema":"nla-hekima-studio-request.v1", "task":"scene_breakdown|dialogue|continuity|visual_brief", "brief":"...", "context":{}, "constraints":[] }`

No key or provider token is ever sent by the browser.
