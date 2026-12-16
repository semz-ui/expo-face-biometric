import type { LiveFace, Rect } from './types';

/** Tuning knobs for live guidance. Raise or lower these after testing on real phones. */
export const LIVE_THRESHOLDS = {
  /** Face width as a share of the oval guide's width. */
  minFaceToGuide: 0.45,
  maxFaceToGuide: 1.2,
  /** How far the face centre may sit from the guide centre, as a share of the guide size. */
  maxOffCentre: 0.12,
  /** Degrees. */
  maxYaw: 12,
  maxPitch: 12,
  maxRoll: 10,
};

export type Hint = 'ok' | 'noFace' | 'multipleFaces' | 'tooFar' | 'tooClose' | 'offCentre' | 'turned' | 'tilted';

export type Assessment = { hint: Hint; face?: LiveFace };

/** Checks whether there is exactly one well-placed, front-facing face inside the guide. */
export function assessFaces(faces: LiveFace[], guide: Rect, t = LIVE_THRESHOLDS): Assessment {
  if (faces.length === 0) return { hint: 'noFace' };
  if (faces.length > 1) return { hint: 'multipleFaces' };
  const face = faces[0];
  const { bounds } = face;

  const sizeRatio = bounds.width / guide.width;
  if (sizeRatio < t.minFaceToGuide) return { hint: 'tooFar', face };
  if (sizeRatio > t.maxFaceToGuide) return { hint: 'tooClose', face };

  const dx = (bounds.x + bounds.width / 2 - (guide.x + guide.width / 2)) / guide.width;
  const dy = (bounds.y + bounds.height / 2 - (guide.y + guide.height / 2)) / guide.height;
  if (Math.abs(dx) > t.maxOffCentre || Math.abs(dy) > t.maxOffCentre) return { hint: 'offCentre', face };

  if (Math.abs(face.yaw) > t.maxYaw || Math.abs(face.pitch) > t.maxPitch) return { hint: 'turned', face };
  if (Math.abs(face.roll) > t.maxRoll) return { hint: 'tilted', face };

  return { hint: 'ok', face };
}
