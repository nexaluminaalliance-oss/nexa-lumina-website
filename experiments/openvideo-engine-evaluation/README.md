# OpenVideo Engine Evaluation (Isolated)

Status: evaluation only. This branch is not production and must not be merged without explicit approval.

## Purpose
Evaluate the upstream OpenVideo React Video Editor as a possible editing engine for NLA Studio. Reuse the upstream editor and engine; do not redesign an editor from scratch.

## Safety boundaries
- No changes to `main`, production deployment, PR #15, or the canonical Hekima repository.
- No production secrets or API keys in this prototype.
- No forked/redistributed OpenVideo derivative is to be sold, rented, relicensed, or sublicensed.
- Keep this work on `experiment/openvideo-engine-evaluation` until acceptance is demonstrated and licensing is confirmed.

## Upstream
- Repository: https://github.com/openvideodev/react-video-editor
- License: https://github.com/openvideodev/react-video-editor/blob/main/LICENSE
- Documentation: https://docs.openvideo.dev/core/00-getting-started
- Browser requirements: WebGL, Web Workers, WebCodecs for export; upstream docs state 2 GB minimum for preview and 4 GB minimum for export.

## Licence assessment
NLA has stated that it is a registered company with 1–3 employees. The upstream Free License explicitly includes for-profit organisations with up to 3 employees and permits commercial use to create videos and images and modifications for the organisation's own use case. It prohibits selling, renting, licensing, relicensing, or sublicensing a derivative of OpenVideo. Treat eligibility as provisional pending written confirmation from OpenVideo for embedding the editor into NLA's own internal creative-production application.

## Acceptance tests (all required)
1. Open in Android Chrome on the target phone.
2. Import one image and see it on the canvas.
3. Add animated text and preview its animation.
4. Import an audio soundtrack and hear playback.
5. Add timed lyric text and verify synchronisation during playback.
6. Export a video file, save it to Android, and play it outside the editor.

Record device/browser details, console errors, export format, duration, file size, and observed failures. Do not claim acceptance from a successful build or page load alone.

## Technical checks before integration
- Confirm clean install and production build using the repository's lockfile/package manager.
- Determine whether the app can be hosted as a Cloudflare Pages-compatible build or needs a separate runtime.
- Inspect all environment variables and disable optional cloud storage/transcription integrations for the first prototype.
- Verify browser WebCodecs codec support on Android before export.
- Test a short 5–10 second 720p project first; increase complexity only after it succeeds.
- Evaluate local project persistence and asset handling on mobile.
- Do not connect NLA's Sunbird or DeepSeek gateways until core editing and export pass.

## Decision gate
Proceed to NLA integration only when all six Android acceptance tests pass, the deployment architecture is understood, and licensing eligibility is confirmed in writing.
