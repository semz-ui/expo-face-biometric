export type Point = { x: number; y: number };

/** A detected face, in pixels of the analyzed image with the origin at the top left. */
export type Face = {
  frame: { left: number; top: number; width: number; height: number };
  /** Eye centers. Either both are present or neither is. */
  leftEye?: Point;
  rightEye?: Point;
};

export class FaceError extends Error {}

/** Faces narrower than this share of the image width are ignored (people in the background). */
export const MIN_FACE_SIZE = 0.15;

/** Shared rule: exactly one face, or a FaceError the user can act on. */
export function pickSingleFace(faces: Face[]): Face {
  if (faces.length === 0) throw new FaceError('No face found. Try again with your face centered and well lit.');
  if (faces.length > 1) throw new FaceError(`Found ${faces.length} faces. Make sure only one person is in the shot.`);
  return faces[0];
}
