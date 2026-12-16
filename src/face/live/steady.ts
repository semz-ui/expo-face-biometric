import type { LiveFace } from './types';

export const STEADY = {
  minFrames: 10,
  minMs: 400,
  /** Largest centre jump between frames, as a share of the face width, that still counts as steady. */
  maxJump: 0.08,
};

export type SteadyState = { frames: number; since: number; cx: number; cy: number };

export const steadyInitial: SteadyState = { frames: 0, since: 0, cx: 0, cy: 0 };

/** Counts consecutive good frames where the face barely moves. */
export function steadyReduce(state: SteadyState, ok: boolean, face: LiveFace | undefined, now: number): SteadyState {
  if (!ok || !face) return steadyInitial;
  const cx = face.bounds.x + face.bounds.width / 2;
  const cy = face.bounds.y + face.bounds.height / 2;
  const jump = Math.hypot(cx - state.cx, cy - state.cy) / face.bounds.width;
  if (state.frames === 0 || jump > STEADY.maxJump) return { frames: 1, since: now, cx, cy };
  return { frames: state.frames + 1, since: state.since, cx, cy };
}

export function isSteady(state: SteadyState, now: number): boolean {
  return state.frames >= STEADY.minFrames && now - state.since >= STEADY.minMs;
}
