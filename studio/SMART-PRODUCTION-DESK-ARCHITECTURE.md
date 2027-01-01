# NLA Smart Production Desk — Project Foundation

Status: Architecture baseline for the first implementation slice  
Date: 2027-01-01  
Repository: `nexa-lumina-website`  
Target branch: `feature/smart-production-desk-foundation`

## Product boundary

NLA Smart Production Desk is one phone-first production environment for podcasts, music, stories, education and business media. It is a creator-controlled tool: the creator makes and approves production decisions. AI assistance is optional and must not silently alter project content.

Ordinary editing, playback, project save/load and export must not require an AI provider. The project must remain usable on Android without the Dell or a continuously available cloud service.

## Existing implementation — verified from source

The current `studio/index.html` already contains:

- Canvas-based 960×540 scene rendering with image/text layers and interpolated keyframes.
- A playhead and scene transport.
- One soundtrack element, with MP3/WAV import in the UI and a 20 MB client-side limit.
- Timed lyric rows and a transcript-review-to-lyrics event.
- Sunbird transcription integration in `transcriber.js`; the client sends language `kik`, requests timestamps and enforces a 20 MB file limit.
- Project JSON format `nla-studio-project`, version 2, with duration, stage, layers, embedded audio data URL and lyrics.
- IndexedDB autosave/restore under database `nla-studio-local`, object store `projects`, record key `current`.
- WebM export using canvas `captureStream` and `MediaRecorder`; soundtrack capture depends on browser audio-element `captureStream`.
- A service worker that caches the app shell and selected static files.

These are source-level findings, not proof of end-to-end Android acceptance. Sunbird transcription and Android export still require real-device verification.

## Known architectural constraints

1. The current state model is scene-centric: `items`, one `audioData` value and `lyrics`.
2. Audio is embedded as a data URL in the project record. This duplicates large media in project JSON and IndexedDB records.
3. The timeline is a single playhead over one scene; there is no shared track/clip model for multiple audio, video and text lanes.
4. The renderer is tied to a fixed 960×540 canvas coordinate system.
5. Export relies on browser-specific capture APIs and has no verified cross-browser fallback.
6. The current IndexedDB store holds a single `current` project record, rather than a multi-project library with separately stored media assets.
7. The service worker's offline app-shell behaviour does not prove offline transcription, export or all editing operations.

## Target project envelope — version 3

The v3 project envelope should separate project structure from media bytes:

```json
{
  "format": "nla-production-project",
  "version": 3,
  "id": "stable-project-id",
  "metadata": {
    "title": "Untitled production",
    "productionType": "podcast",
    "createdAt": "ISO-8601",
    "updatedAt": "ISO-8601"
  },
  "settings": {
    "frame": { "width": 1920, "height": 1080 },
    "frameRate": 30,
    "sampleRate": 48000
  },
  "assets": [
    {
      "id": "stable-asset-id",
      "kind": "audio",
      "name": "recording.m4a",
      "mimeType": "audio/mp4",
      "storageKey": "asset-id",
      "duration": 0
    }
  ],
  "timeline": {
    "duration": 0,
    "tracks": [
      {
        "id": "stable-track-id",
        "kind": "audio",
        "name": "Audio 1",
        "muted": false,
        "clips": [
          {
            "id": "stable-clip-id",
            "assetId": "stable-asset-id",
            "start": 0,
            "sourceStart": 0,
            "sourceEnd": 0,
            "gain": 1,
            "fadeIn": 0,
            "fadeOut": 0
          }
        ]
      }
    ]
  },
  "transcript": { "segments": [] },
  "extensions": {}
}
```

This is a target envelope, not a claim that every field or editing operation is already implemented. IDs must be stable; time values are seconds; media bytes belong in a separate asset store. Additional track kinds and clip properties can be added without breaking the core envelope.

## Compatibility and migration

- Continue reading existing `nla-studio-project` v2 files.
- Preserve original media and existing v2 data during migration.
- Convert v2 scene layers, soundtrack and lyrics into a v3-compatible project representation through an explicit, testable adapter.
- Do not silently overwrite a v2 source file.
- Do not remove the existing v2 save/open path until the new path passes acceptance tests.

## First vertical slice

Implement only the shared project foundation:

1. Create a named project with a stable ID and production type.
2. Represent one imported audio file as a media asset and one audio clip on an audio track.
3. Store project metadata separately from media bytes in IndexedDB.
4. Reopen the project and resolve its media asset.
5. Validate the project structure and report missing/corrupt assets without silently discarding the project.

No multitrack mixing, waveform editing, AI features, visual redesign or export rewrite is included in this slice.

## Acceptance criteria

- A project can be created with a stable ID and title.
- An imported audio asset is stored as a Blob, not duplicated into the project JSON as a data URL.
- A project references the asset by ID and places it on an audio track.
- Closing and reopening the app restores the project and its audio asset.
- Existing v2 project files remain readable through the existing path.
- Missing asset references produce a visible recoverable error.
- Save/load operations work without DeepSeek or Sunbird calls.
- Automated tests cover project creation, schema validation, v2 adaptation and missing-asset detection.
- Android acceptance is reported separately from automated/source-level checks.

## Explicit non-goals

- Autonomous editing or publishing.
- Automatic AI decisions.
- Replacing the current interface before the data model is proven.
- Merging PR #13, changing `main`, or changing the canonical Hekima repository.
- Production deployment without explicit approval.

## Implementation sequence

1. Add and test a pure project-model module and v2 adapter.
2. Add a multi-project IndexedDB repository with a separate media-asset store.
3. Integrate create/import/save/reopen into the existing Studio with the smallest UI change.
4. Add an Android acceptance checklist and verify on the actual phone.
5. Expand to additional track types only after the first slice is reliable.


## Implementation checkpoint — 1 January 2027

The first persistence integration is now wired into the existing Studio page on the isolated foundation branch.

- The browser loads `project-model.js` and `project-store.js` before the existing Studio application script.
- Autosave writes a version 3 project record to `nla-smart-production-desk` and stores soundtrack/image Blobs separately in the `assets` object store.
- Media references use stable storage keys. The current soundtrack uses a stable key; image keys derive from the existing layer identity.
- Replaced media is detected by its data URL source, not merely file size and MIME type.
- Restore reads the new project and resolves media Blobs back into the existing renderer's data-URL format.
- If no new-format project exists, restore reads the previous `nla-studio-local` record. The old database is not deleted or overwritten by migration.
- A failed new-format restore reports a recovery warning; it does not delete the old recovery record.
- Added Node tests for the project model and static checks that the Studio is wired to the new store.
- Added a GitHub Actions workflow for syntax checks, tests and the existing Studio integration validator.

### Verification boundary

The GitHub Actions workflow has been committed, but no workflow run was returned for the latest branch commit. Therefore CI is not yet verified. The IndexedDB operations have not been exercised in a real Android browser, and project save/reopen is not yet accepted as device-verified. No deployment or merge has occurred.


## Browser acceptance test added — 1 January 2027

Added `studio/tests/project-storage.browser.cjs`, a Playwright/Chromium round-trip test designed for a 390×844 mobile viewport. It imports a small image and WAV file, waits for separate project and media records, checks that media is stored as Blob objects rather than embedded in project JSON, reloads the page, and checks that audio and image are restored.

The GitHub Actions workflow now installs Chromium and runs this browser test alongside the Node model tests and existing Studio validator.

**Status:** test source and workflow are committed. No GitHub Actions run has yet been returned for the latest commit, so this browser test is not yet reported as passed. Chromium emulation is not a substitute for a physical Android acceptance test.


## Timeline editing checkpoint — 1 January 2027

The first interactive timeline editing pass is committed.

- Video lane now represents imported image layers as visual clips.
- Audio lane represents the soundtrack clip.
- Text lane represents transcript segments.
- Selecting a clip exposes start and duration fields.
- Applying an edit validates project bounds and, for media clips, source duration; it saves the updated project locally.
- Clip and transcript segment IDs are made stable across autosave rebuilds so timing overrides can be retained in the project extension `timelineEdits`.
- Timeline clips remain selectable controls; audio selection seeks playback, video selection selects the matching visual layer, and text selection seeks the transcript segment.

**Not yet verified:** automated GitHub Actions execution, physical Android interaction, audio trimming playback behaviour, and full visual drag-and-drop editing. The current timing editor uses numeric controls rather than drag handles. No deployment or merge has been performed.


### Clip timing editor refinement

The clip timing controls now support editing selected video, audio and transcript clips by start time and duration. Changes are validated against project bounds and source-media duration, then written to the local project. Stable clip IDs and the `timelineEdits` project extension preserve timing changes across autosave rebuilds. The selected clip is restored after autosave refresh so the inspector does not unexpectedly clear while the user is editing.

The editor is numeric-input based; drag handles and waveform editing remain future work. Automated and physical-device execution is still pending.


### CI investigation checkpoint — 1 January 2027

- Corrected several over-escaped regular expressions in the Studio integration tests so they check the actual HTML/script strings.
- Added a `workflow_dispatch` trigger to the Studio validation workflow, alongside its existing push and pull-request triggers.
- The repository is public and the connected GitHub identity has admin, maintain, and push permissions.
- GitHub's commit-run lookup still returns no workflow runs for the latest push, and the commit status endpoint returns no statuses. This does not establish whether Actions are disabled, restricted by repository policy, or whether the connector is not surfacing the runs.
- The available GitHub integration exposes run lookup and rerun operations, but no workflow-dispatch operation. Therefore a manual dispatch could not be initiated from this session.

**Verification remains pending.** Do not interpret the absence of runs as a passing test result.
