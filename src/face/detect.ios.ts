import { detectFaces } from '../../modules/vision-face-detection';

import { MIN_FACE_SIZE, pickSingleFace, type Face } from './types';

export { FaceError } from './types';

/** Detects exactly one face with Apple Vision; throws FaceError otherwise. */
export async function detectSingleFace(uri: string): Promise<Face> {
  const { width, faces } = await detectFaces(uri);
  return pickSingleFace(
    faces
      .filter((f) => f.frame.width >= width * MIN_FACE_SIZE)
      .map(({ frame, leftEye, rightEye }) => ({ frame, leftEye, rightEye })),
  );
}
