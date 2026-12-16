import * as SecureStore from 'expo-secure-store';

/** Failed face checks allowed within WINDOW_MS before face checks are locked. */
export const MAX_FAILURES = 3;
const WINDOW_MS = 30 * 60_000;
const LOCK_MS = 30 * 60_000;

type Record = { count: number; firstFailAt: number; lockedUntil?: number };

// Counts and times only, never face data. Kept across screens, restarts and logouts,
// so leaving the verify screen no longer resets the tries.
const key = (employeeId: string) => `face_attempts_${employeeId.replace(/[^A-Za-z0-9._-]/g, '_')}`;

async function read(employeeId: string): Promise<Record | null> {
  try {
    const raw = await SecureStore.getItemAsync(key(employeeId));
    return raw ? (JSON.parse(raw) as Record) : null;
  } catch {
    return null;
  }
}

/** When face checks are locked for this employee, the time they unlock; otherwise null. */
export async function getLockedUntil(employeeId: string): Promise<Date | null> {
  const r = await read(employeeId);
  return r?.lockedUntil && r.lockedUntil > Date.now() ? new Date(r.lockedUntil) : null;
}

/** Records one failed face check. Returns how many tries are left and, if now locked, until when. */
export async function recordFailure(employeeId: string): Promise<{ left: number; lockedUntil: Date | null }> {
  const now = Date.now();
  const prev = await read(employeeId);
  const fresh = !prev || now - prev.firstFailAt > WINDOW_MS || (prev.lockedUntil !== undefined && prev.lockedUntil <= now);
  const next: Record = fresh ? { count: 1, firstFailAt: now } : { ...prev, count: prev.count + 1 };
  if (next.count >= MAX_FAILURES) next.lockedUntil = now + LOCK_MS;
  await SecureStore.setItemAsync(key(employeeId), JSON.stringify(next));
  return {
    left: Math.max(0, MAX_FAILURES - next.count),
    lockedUntil: next.lockedUntil ? new Date(next.lockedUntil) : null,
  };
}

/** Clears the failures after a successful clock-in. */
export async function resetFailures(employeeId: string): Promise<void> {
  await SecureStore.deleteItemAsync(key(employeeId)).catch(() => {});
}
