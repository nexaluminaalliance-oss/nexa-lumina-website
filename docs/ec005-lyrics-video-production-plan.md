# EC-005 — Lyrics Video Production

## Objective

Turn the existing NLA Studio into a dependable, phone-first production system for short lyric videos. The lyric-video workflow is the first complete product workflow and the reusable foundation for later creative production: music videos, narrative videos, podcasts, and other NLA media.

Do not create a parallel application. Extend the existing Studio. Keep the canonical Hekima repository untouched. Do not deploy or merge without explicit approval.

## Architecture decision

The foundation is a **single project model and master timeline**, not a collection of disconnected editing controls.

Every time-based element must use the same project timebase:
- soundtrack source and its selected in/out range;
- lyric cues and their start/end times;
- scenes and their start/end times;
- visual layers and their animation keyframes;
- transitions and audio fade envelopes;
- preview and exported media.

Audio trimming and fades are important, but they must be implemented as non-destructive timeline properties and applied consistently in preview and export. Do not destructively rewrite the user's original audio.

## Evidence from the current implementation

The current Studio is a single-page application in `studio/index.html`, with a separate transcription client in `studio/transcriber.js`.

Current foundations:
- one canvas stage (960×540);
- image and text layers with interpolated keyframes;
- one uploaded MP3/WAV audio source;
- timed lyric cues and a reviewed Sunbird transcription flow;
- local project recovery through IndexedDB and explicit JSON project files;
- canvas capture plus MediaRecorder WebM export.

Current limitations that affect architecture:
- project format is version 2 and stores one audio data URL, one project duration, layers and lyrics;
- project duration is currently derived from the audio duration and capped at 120 seconds;
- there is no explicit audio source in-point/out-point or fade envelope;
- playback advances a JavaScript animation clock and only loosely follows audio time updates, so audio should become the master clock during playback;
- the current exporter has browser-dependent audio capture and WebM support, and has no demonstrated Android acceptance result;
- the current scene model is effectively one scene/stage, not a multi-scene sequence.

These are source-code observations, not proof of deployed behaviour or Android compatibility.

## Delivery sequence

### EC-005.1 — Project and timeline foundation

Build and test the canonical timeline model before adding editing controls.

Deliver:
1. A versioned project model with explicit project duration and timebase.
2. A non-destructive audio source range: source duration, in-point, out-point, and derived effective duration.
3. Fade-in/fade-out metadata represented in project time and constrained to the selected audio range.
4. A common project-time coordinate for lyrics, scenes, keyframes and audio.
5. A single playback clock: audio media time drives visual preview when audio is present; a monotonic clock is used only when there is no audio.
6. A version-2 project migration path that preserves existing projects and media.
7. Pure model tests for validation, clamping, duration calculation, migration, and boundary cases.

Acceptance:
- Existing version-2 projects open without losing audio, lyrics, or visual layers.
- Trim and fade values survive save, local recovery, and reopen.
- Invalid, negative, reversed, or out-of-source ranges are rejected or safely normalised.
- Playback, lyric visibility, animation and export all agree on the same project time.
- No destructive change is made to the original audio bytes.

### EC-005.2 — Audio editing and reliable preview

Deliver:
- Phone-usable trim handles and numeric in/out controls.
- Fade-in/fade-out controls with clear duration feedback.
- Preview audio gain envelopes and ensure playback seeks to the selected in-point and stops at the selected out-point.
- Clear reset/undo behaviour for audio edits.

Acceptance:
- Preview respects trim and fades at start, middle and end boundaries.
- Editing remains non-destructive.
- No timing drift is observed in repeatable tests.

### EC-005.3 — Lyric and scene timeline

Deliver:
- A readable, touch-friendly timeline with a visible time ruler and tracks.
- Editable lyric cue placement, duration, ordering and overlap behaviour.
- Multiple scenes with start/end times and transitions.
- Scene-local visual layers and keyframes mapped to project time.
- Colour, typography, text placement and visual styling controls.

Acceptance:
- A user can build and preview a complete short lyric video without manually calculating every timestamp.
- Scene changes, lyric cues and animation remain aligned after save/reopen.

### EC-005.4 — Export and Android acceptance

Deliver:
- A capability-checked export path with clear progress, completion and failure states.
- Reliable audio/video muxing for supported Android browsers; do not assume MediaRecorder or audio capture support.
- Graceful fallback when a format or browser capability is unavailable.
- Android save/share workflow and output validation.

Acceptance:
- On an actual Android phone, create and export a complete, synchronised video under 120 seconds.
- Verify the downloaded file opens and plays with both picture and sound.
- Verify first, middle and final lyric cues against the soundtrack.
- Record browser/device, output format, duration and test result.

## Test and change discipline

For each increment:
1. State one objective and measurable acceptance criteria.
2. Inspect current source and existing project compatibility.
3. Add tests for the model/behaviour before or alongside implementation.
4. Make the smallest coherent change.
5. Run syntax, unit, integration and workflow checks available in GitHub Actions.
6. Report precisely what passed and what remains unverified.

Automated checks do not substitute for real Android testing. Do not merge or deploy until Kish explicitly approves.

## Explicit non-goals for the first increment

- Do not build a new app or replace the existing Studio.
- Do not add cloud project sync, accounts, or media hosting.
- Do not introduce a large external editor framework without evidence it is necessary.
- Do not claim MP4 support or Android export success before testing it.
- Do not modify the canonical Hekima repository.
