import { useCallback, useEffect, useEffectEvent, useRef, useState, type RefObject } from 'react';
import type { CameraOutput, CameraRef } from 'react-native-vision-camera';
import {
  createFaceDetectorOutput,
  transformFacesToPreviewCoordinates,
  type Face,
} from 'react-native-vision-camera-face-detector';

import { blinkInitial, blinkReduce, type BlinkStage, type BlinkState } from './liveness';
import { assessFaces, type Hint } from './quality';
import { isSteady, steadyInitial, steadyReduce, type SteadyState } from './steady';
import type { LiveFace, Rect } from './types';

/**
 * align   – waiting for one steady, centred, front-facing face
 * blink   – face is good; waiting for a blink
 * capture – blink seen: the screen should take the photo now, then call restart()
 */
export type LivePhase = 'align' | 'blink' | 'capture';

export type LiveFaceState = {
  hint: Hint;
  phase: LivePhase;
  blinkStage: BlinkStage;
  /** Face box in preview coordinates, for drawing. */
  faceRect?: Rect;
};

const INITIAL: LiveFaceState = { hint: 'noFace', phase: 'align', blinkStage: 'waitingOpen' };

/** Treat the face as gone if the detector reports nothing for this long. */
const SILENCE_MS = 500;
/** Redraw the face box at most this often. */
const BOX_REDRAW_MS = 66;

/** Copies the fields we use out of the native face object into plain numbers. */
function toLiveFace(f: Face): LiveFace {
  return {
    bounds: { x: f.bounds.x, y: f.bounds.y, width: f.bounds.width, height: f.bounds.height },
    yaw: f.yawAngle,
    pitch: f.pitchAngle,
    roll: f.rollAngle,
    leftEyeOpen: f.leftEyeOpenProbability,
    rightEyeOpen: f.rightEyeOpenProbability,
    trackingId: f.trackingId,
  };
}

/**
 * Creates the native face detector camera output once, and forwards its results
 * to whichever listener is attached. The package's own hooks rebuild the output
 * on every render, which would restart the camera session each time the screen updates.
 */
function createLiveDetector() {
  let onFaces: ((faces: Face[]) => void) | null = null;
  let onError: ((error: Error) => void) | null = null;
  const output: CameraOutput = createFaceDetectorOutput({
    performanceMode: 'fast',
    runClassifications: true, // eye-open probabilities for the blink check
    trackingEnabled: true,
    minFaceSize: 0.15,
    cameraFacing: 'front',
    mirrorMode: 'auto',
    autoMode: true, // bounds in camera coordinates; converted to the preview by the listener
    onFacesDetected: (faces) => onFaces?.(faces),
    onError: (error) => onError?.(error),
  });
  return {
    output,
    listen(faces: typeof onFaces, error: typeof onError) {
      onFaces = faces;
      onError = error;
      return () => {
        onFaces = null;
        onError = null;
      };
    },
  };
}

type Options = {
  cameraRef: RefObject<CameraRef | null>;
  /** The oval guide in preview coordinates; updated on layout. */
  guideRef: RefObject<Rect | null>;
  /** Ignore frames while false (e.g. while a photo is being processed). */
  enabled: boolean;
  onError?: (error: Error) => void;
  /** Called once when the blink check passes: take the photo, then call restart(). */
  onBlinkPassed?: () => void;
};

/**
 * Live face guidance + blink check on camera frames.
 * Attach the returned `output` to the VisionCamera `<Camera outputs={[...]}>`.
 */
export function useLiveFace({ cameraRef, guideRef, enabled, onError, onBlinkPassed }: Options) {
  const [state, setState] = useState<LiveFaceState>(INITIAL);
  const [detector] = useState(createLiveDetector);

  const phase = useRef<LivePhase>('align');
  const steady = useRef<SteadyState>(steadyInitial);
  const blink = useRef<BlinkState | null>(null);
  const lastFramesAt = useRef(0);
  const lastBoxAt = useRef(0);
  const blinkPassed = useEffectEvent(() => onBlinkPassed?.());
  const reportError = useEffectEvent((error: Error) => onError?.(error));

  /** Advances the state machine by one frame. Returns true when the blink check has just passed. */
  const process = useCallback(
    (faces: LiveFace[]): boolean => {
      const guide = guideRef.current;
      if (!guide) return false;
      const before = phase.current;
      const now = Date.now();
      const { hint, face } = assessFaces(faces, guide);
      const ok = hint === 'ok';

      if (phase.current === 'align') {
        steady.current = steadyReduce(steady.current, ok, face, now);
        if (isSteady(steady.current, now)) {
          phase.current = 'blink';
          blink.current = blinkInitial(now, face?.trackingId);
        }
      } else if (phase.current === 'blink' && blink.current) {
        // Small movements are fine while blinking; losing or swapping the face is not.
        blink.current = blinkReduce(blink.current, faces.length === 1 ? faces[0] : undefined, now);
        if (blink.current.reset === 'lost' || blink.current.reset === 'swapped') {
          phase.current = 'align';
          steady.current = steadyInitial;
        } else if (blink.current.stage === 'passed') {
          phase.current = 'capture';
        }
      }

      const drawBox = now - lastBoxAt.current >= BOX_REDRAW_MS || faces.length !== 1;
      if (drawBox) lastBoxAt.current = now;

      setState((prev) => {
        const next: LiveFaceState = {
          hint,
          phase: phase.current,
          blinkStage: blink.current?.stage ?? 'waitingOpen',
          faceRect: drawBox ? faces[0]?.bounds : prev.faceRect,
        };
        const same =
          prev.hint === next.hint &&
          prev.phase === next.phase &&
          prev.blinkStage === next.blinkStage &&
          prev.faceRect === next.faceRect;
        return same ? prev : next;
      });
      return before !== 'capture' && phase.current === 'capture';
    },
    [guideRef],
  );

  useEffect(() => {
    if (!enabled) return;
    const stopListening = detector.listen(
      (faces) => {
        lastFramesAt.current = Date.now();
        const camera = cameraRef.current;
        if (faces.length > 0 && camera?.preview == null) return;
        const inPreview = faces.length > 0 && camera ? transformFacesToPreviewCoordinates(faces, camera) : [];
        if (process(inPreview.map(toLiveFace))) blinkPassed();
      },
      (error) => reportError(error),
    );
    // The detector may go quiet instead of reporting zero faces.
    const silence = setInterval(() => {
      if (Date.now() - lastFramesAt.current > SILENCE_MS) process([]);
    }, 250);
    return () => {
      stopListening();
      clearInterval(silence);
    };
  }, [enabled, detector, cameraRef, process]);

  /** Back to the start: call after a capture, or to retry. */
  const restart = useCallback(() => {
    phase.current = 'align';
    steady.current = steadyInitial;
    blink.current = null;
    setState(INITIAL);
  }, []);

  return { output: detector.output, ...state, restart };
}
