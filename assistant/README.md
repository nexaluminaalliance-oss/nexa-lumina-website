# Nexa Lumina Assistant — Android Edition

A lightweight installable PWA designed for the Samsung Galaxy A16.

## Current implementation
- Responsive mobile-first assistant interface.
- Browser speech recognition for voice dictation where supported.
- Browser text-to-speech for spoken replies where supported.
- Conversation history held in the current page session.
- Configurable HTTPS gateway URL; provider secrets are never stored in the browser.
- PWA manifest, icon and offline app-shell caching.

## Important current limitation
The user interface is implemented, but the general assistant API is not yet connected. The existing `/gateway/worker.js` is a creative-workflow adapter with a different request schema; it is not a general chat endpoint. Do not point this app at that endpoint and claim it is connected.

## Required API contract
The UI expects a POST endpoint accepting:
```json
{
  "schema": "nla-assistant-chat.v1",
  "messages": [
    {"role": "user", "content": "Hello"}
  ]
}
```
A successful response should be JSON:
```json
{"reply":"Hello. How can I help?"}
```

## Security gate before deployment
- Keep the model API key in a Cloudflare Worker secret only.
- Add real user authentication or verified anti-abuse protection before exposing the endpoint publicly.
- Add provider spending limits and request/token limits.
- Restrict CORS to the deployed Assistant origin.
- Do not treat CORS/origin checks alone as authentication.
- Test the endpoint and PWA on the actual Galaxy A16 before calling the app complete.

## Install on Android
After deployment over HTTPS, open the Assistant URL in Chrome and use the browser menu → Add to Home screen / Install app.
