/**
 * NLA Studio project-time model.
 *
 * Project time always starts at zero. Audio source time is mapped through the
 * non-destructive [inPoint, outPoint] range. Lyrics and visual keyframes remain
 * expressed in project seconds; audio fades are expressed in project seconds.
 */
export const PROJECT_FORMAT = "nla-studio-project";
export const PROJECT_VERSION = 3;

const finite = value => typeof value === "number" && Number.isFinite(value);

export function createAudioTimeline(sourceDuration, options = {}) {
  if (!finite(sourceDuration) || sourceDuration <= 0) {
    throw new RangeError("Audio source duration must be a positive finite number.");
  }
  const inPoint = options.inPoint ?? 0;
  const outPoint = options.outPoint ?? sourceDuration;
  const fadeIn = options.fadeIn ?? 0;
  const fadeOut = options.fadeOut ?? 0;
  if (![inPoint, outPoint, fadeIn, fadeOut].every(finite)) {
    throw new TypeError("Audio timeline values must be finite numbers.");
  }
  if (inPoint < 0 || outPoint > sourceDuration || outPoint <= inPoint) {
    throw new RangeError("Audio range must be inside the source and have positive duration.");
  }
  const duration = outPoint - inPoint;
  if (fadeIn < 0 || fadeOut < 0 || fadeIn > duration || fadeOut > duration) {
    throw new RangeError("Fade durations must be within the selected audio duration.");
  }
  if (fadeIn + fadeOut > duration) {
    throw new RangeError("Fade-in and fade-out cannot overlap beyond the selected duration.");
  }
  return { sourceDuration, inPoint, outPoint, fadeIn, fadeOut, duration };
}

export function projectTimeToSourceTime(audioTimeline, projectTime) {
  if (!audioTimeline || !finite(projectTime)) {
    throw new TypeError("A valid audio timeline and finite project time are required.");
  }
  return audioTimeline.inPoint + Math.max(0, Math.min(audioTimeline.duration, projectTime));
}

export function audioEnvelope(audioTimeline, projectTime) {
  if (!audioTimeline || !finite(projectTime)) {
    throw new TypeError("A valid audio timeline and finite project time are required.");
  }
  if (projectTime < 0 || projectTime > audioTimeline.duration) return 0;
  const { fadeIn, fadeOut, duration } = audioTimeline;
  const fadeInGain = fadeIn > 0 ? Math.min(1, projectTime / fadeIn) : 1;
  const remaining = duration - projectTime;
  const fadeOutGain = fadeOut > 0 ? Math.min(1, remaining / fadeOut) : 1;
  return Math.max(0, Math.min(1, fadeInGain, fadeOutGain));
}

export function migrateProject(project) {
  if (!project || project.format !== PROJECT_FORMAT || !Array.isArray(project.layers)) {
    throw new TypeError("Unsupported or invalid NLA Studio project.");
  }
  if (project.version === PROJECT_VERSION) {
    let audio = null;
    if (project.audio) {
      if (project.audio.dataUrl !== undefined && typeof project.audio.dataUrl !== "string") {
        throw new TypeError("Audio data must be a string.");
      }
      if (project.audio.sourceDuration === null && project.audio.metadataPending === true) {
        const duration = project.audio.outPoint;
        if (!finite(duration) || duration <= 0 || project.audio.inPoint !== 0) {
          throw new RangeError("Pending audio metadata requires a valid zero-based legacy range.");
        }
        audio = { ...project.audio, duration };
      } else {
        audio = { ...project.audio, ...createAudioTimeline(project.audio.sourceDuration, project.audio) };
      }
    }
    return {
      ...project,
      duration: audio ? audio.duration : project.duration,
      audio,
      timebase: { unit: "seconds", fps: 30 }
    };
  }
  if (project.version !== 2) {
    throw new RangeError("Only version-2 and version-3 projects are supported.");
  }
  const legacyDuration = project.duration;
  if (!finite(legacyDuration) || legacyDuration <= 0) {
    throw new RangeError("Legacy project duration must be positive and finite.");
  }
  let audio = null;
  if (project.audio) {
    // Version 2 did not persist the source's true media duration. Its project
    // duration may have been capped, so do not pretend it is source metadata.
    audio = {
      ...project.audio,
      sourceDuration: null,
      inPoint: 0,
      outPoint: legacyDuration,
      fadeIn: 0,
      fadeOut: 0,
      duration: legacyDuration,
      metadataPending: true
    };
  }
  return {
    ...project,
    version: PROJECT_VERSION,
    duration: legacyDuration,
    timebase: { unit: "seconds", fps: 30 },
    audio
  };
}
