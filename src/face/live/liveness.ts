import type { LiveFace } from './types';

/**
 * Blink check: eyes open → closed → open again, on the same tracked face.
 *
 * This stops someone holding up a printed photo. It does NOT stop a video of
 * the person played on a screen, or a mask: treat it as a basic check only.
 */
export const BLINK = {
  open: 0.8,
  closed: 0.3,
  /** Eyes must close within this long of the check starting, or it restarts. */
  closeWithinMs: 3000,
  /** The whole blink must finish within this long, or it restarts. */
  timeoutMs: 6000,
  /** Losing the face for longer than this restarts the check. */
  lostMs: 500,
};

export type BlinkStage = 'waitingOpen' | 'open' | 'closed' | 'passed';

export type BlinkState = {
  stage: BlinkStage;
  startedAt: number;
  lastSeenAt: number;
  trackingId?: number;
  /** True when this state is a restart caused by losing or swapping the face. */
  reset?: 'lost' | 'swapped' | 'timeout';
};

export function blinkInitial(now: number, trackingId?: number): BlinkState {
  return { stage: 'waitingOpen', startedAt: now, lastSeenAt: now, trackingId };
}

const both = (f: LiveFace, test: (p: number) => boolean) =>
  f.leftEyeOpen !== undefined && f.rightEyeOpen !== undefined && test(f.leftEyeOpen) && test(f.rightEyeOpen);

/** Advances the blink check by one frame. `face` is undefined when there isn't exactly one face. */
export function blinkReduce(state: BlinkState, face: LiveFace | undefined, now: number): BlinkState {
  if (state.stage === 'passed') return state;

  if (!face) {
    return now - state.lastSeenAt > BLINK.lostMs ? { ...blinkInitial(now), reset: 'lost' } : state;
  }
  if (state.trackingId !== undefined && face.trackingId !== undefined && face.trackingId !== state.trackingId) {
    return { ...blinkInitial(now, face.trackingId), reset: 'swapped' };
  }

  const seen = { ...state, lastSeenAt: now, trackingId: state.trackingId ?? face.trackingId, reset: undefined };
  if (now - state.startedAt > BLINK.timeoutMs) return { ...blinkInitial(now, seen.trackingId), reset: 'timeout' };

  const isOpen = both(face, (p) => p > BLINK.open);
  const isClosed = both(face, (p) => p < BLINK.closed);

  switch (state.stage) {
    case 'waitingOpen':
      return isOpen ? { ...seen, stage: 'open', startedAt: now } : seen;
    case 'open':
      if (isClosed) return { ...seen, stage: 'closed' };
      if (now - state.startedAt > BLINK.closeWithinMs) return { ...blinkInitial(now, seen.trackingId), reset: 'timeout' };
      return seen;
    case 'closed':
      return isOpen ? { ...seen, stage: 'passed' } : seen;
  }
}
