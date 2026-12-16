// Android (and the default for other platforms): Google ML Kit.
// iOS uses Apple Vision instead, see detect.ios.ts.
import FaceDetection from '@react-native-ml-kit/face-detection';

import { MIN_FACE_SIZE, pickSingleFace, type Face } from './types';

export { FaceError } from './types';

/** Detects exactly one face with ML Kit; throws FaceError otherwise. */
export async function detectSingleFace(uri: string): Promise<Face> {
  const faces = await FaceDetection.detect(uri, {
    performanceMode: 'accurate',
    landmarkMode: 'all',
    minFaceSize: MIN_FACE_SIZE,
  });
  return pickSingleFace(
    faces.map(({ frame, landmarks }) => {
      const l = landmarks?.leftEye?.position;
      const r = landmarks?.rightEye?.position;
      return l && r ? { frame, leftEye: l, rightEye: r } : { frame };
    }),
  );
}
