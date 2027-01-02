# Smart Production Desk — Product Gap Audit
Date: 2027-01-02
Branch: feature/smart-production-desk-foundation

## Product objective (unchanged)
Build one Android-first, River-standard creative production workspace for Kish's real work. It must support podcasts, music, stories, publishing, business communication and education through a shared production foundation. Kish remains producer, editor and final authority. The product is smart, not autonomous.

## Experience benchmark
The River Companion precedent sets the quality bar: futuristic and immersive mission-control aesthetic, strong hierarchy, purposeful motion, phone-first ergonomics, integrated intelligence and serious functionality. The approved Production Desk direction specifically calls for a large visual preview; a horizontally navigable, multi-lane Video/Text/Audio timeline; media import/library; and dedicated Media, Text, Audio and Presenter workspaces.

## Verified current strengths
- Android Cloudflare Pages preview opens on the user's device.
- Local project save/restore was confirmed by the user on Android after refresh.
- Existing project model v3 defines project metadata, assets, tracks, clips, transcript segments and extensions.
- IndexedDB store separates project metadata and binary assets.
- Existing UI has a canvas preview, playback controls, scene layers, basic inspector, visible Video/Text/Audio timeline lanes, soundtrack import, Gĩkũyũ transcription/review, timed lyrics, Hekima gateway panel and WebM export.
- GitHub Actions browser persistence validation passed.
- Preview deployment is isolated to a Cloudflare Pages preview branch; main and production are untouched.

## Gaps against the agreed product
1. **Visual identity and hierarchy:** current UI is a compact scene-editor page with a generic header and stacked forms. It does not yet deliver the River mission-control level of polish, density, navigation or intentional motion.
2. **Workspace architecture:** Media, Text, Audio and Presenter are not first-class navigable workspaces. Controls are scattered down one long page and in a generic side panel.
3. **Timeline:** three lanes are visible, but they are not yet a complete touch-first multitrack editor. The current legacy scene/lyrics model and v3 project model are not fully unified as the editing source of truth.
4. **Media library:** import exists for image and soundtrack, but there is no proper browsable project media bin with asset management and placement workflows.
5. **Audio:** one soundtrack player exists. Independent audio clips, multiple tracks, trim/source ranges, gain, fades and mastering controls are not yet fully implemented in the UI/playback/export pipeline.
6. **Video:** image layers and scene animation exist, but arbitrary video clip import, decoding, timeline editing and synchronized playback/export are not established.
7. **Text and Presenter:** timed lyrics exist; a general title/caption system and Presenter workspace are not established as complete workflows.
8. **Project library:** local persistence is proven for the current project, but a polished multi-project library, project switching and robust media lifecycle UX are still missing.
9. **Export:** WebM export exists but relies on browser-specific MediaRecorder and audio capture behavior. Android compatibility and production-grade export need real-device acceptance tests.
10. **AI boundary:** the existing Hekima panel is scene-oriented. Future AI assistance must be contextual, optional, reviewable and never autonomously apply, publish, overwrite or commit.

## Build direction
- Preserve the verified project model, IndexedDB store, Android PWA delivery and current working save/restore.
- Rework the application shell and navigation around the approved production workspace, rather than treating the scene editor as the product.
- Keep the large preview and timeline central; make Media, Text, Audio and Presenter explicit workspace destinations.
- Build the first complete production journey around podcast creation, but implement shared primitives that also serve music, stories, education and business media.
- Do not add autonomous behavior.
- Do not merge to main or deploy production without explicit approval.

## Acceptance gates
A visual refresh alone is not completion. The first workspace milestone must be judged on:
- River-standard visual hierarchy and coherent mobile interaction.
- Working workspace navigation.
- Working media import and project persistence.
- Timeline clips that can be selected and edited without losing data.
- No regression in Android save/restore.
- Clear separation between local editing and optional AI calls.

## Current conclusion
The existing preview is a useful, verified technical foundation. It is not yet the intended Smart Production Desk experience. The product objective remains unchanged.
