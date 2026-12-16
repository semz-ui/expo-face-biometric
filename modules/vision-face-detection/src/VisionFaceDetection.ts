import { requireNativeModule } from 'expo';

export type VisionPoint = { x: number; y: number };

/** One face. Coordinates are in pixels of the input image, origin at the top left. */
export type VisionFace = {
  frame: { left: number; top: number; width: number; height: number };
  /** Detection confidence, 0 to 1. */
  confidence: number;
  /** Pupil (or eye-outline center) of the eye on the left side of the image. */
  leftEye?: VisionPoint;
  /** Pupil (or eye-outline center) of the eye on the right side of the image. */
  rightEye?: VisionPoint;
};

export type VisionDetectionResult = {
  /** Pixel size of the image as Vision saw it. */
  width: number;
  height: number;
  faces: VisionFace[];
};

type VisionFaceDetectionModule = {
  detectFaces(uri: string): Promise<VisionDetectionResult>;
};

const native = requireNativeModule<VisionFaceDetectionModule>('VisionFaceDetection');

/** Runs Apple Vision face + landmark detection on the image file at `uri` (file:// URL or path). */
export function detectFaces(uri: string): Promise<VisionDetectionResult> {
  return native.detectFaces(uri);
}
