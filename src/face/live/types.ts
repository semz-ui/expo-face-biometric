export type Rect = { x: number; y: number; width: number; height: number };

/**
 * A face from a live camera frame, copied out of the native detector into
 * plain numbers. `bounds` is in preview-view coordinates (points).
 */
export type LiveFace = {
  bounds: Rect;
  /** Degrees. Yaw = turned left/right, pitch = up/down, roll = head tilt. */
  yaw: number;
  pitch: number;
  roll: number;
  /** 0 (closed) to 1 (open); undefined when the detector could not tell. */
  leftEyeOpen?: number;
  rightEyeOpen?: number;
  /** Stays the same while the detector follows the same face across frames. */
  trackingId?: number;
};
