import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { clockEmployee, type ClockType } from '@/api/attendance';
import { UnauthorizedError } from '@/api/client';
import type { Employee } from '@/api/types';
import { useSession } from '@/auth/session';
import { FaceCapture } from '@/components/face-capture';
import { Button, Centered, palette, ui } from '@/components/ui-kit';
import { FaceError, getEmbeddings, isSamePerson, MATCH_THRESHOLD, prepareFace } from '@/face';
import { getLockedUntil, recordFailure, resetFailures } from '@/face/attempts';
import { useReferenceFace } from '@/face/useReferenceFace';
import { getAccurateLocation, LocationError, openAppSettings, type Fix } from '@/location/get-location';

/** Matching captures needed in a row, so one lucky photo is not enough. */
const MATCHES_NEEDED = 2;

const timeOf = (d: Date) => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

const LABEL: Record<ClockType, string> = { 'clock-in': 'Clock in', 'clock-out': 'Clock out' };

type Phase =
  | { kind: 'checkingLock' }
  | { kind: 'capture'; matched: number; message?: string }
  | { kind: 'clocking' }
  | { kind: 'success'; at: Date; message?: string }
  | { kind: 'apiError'; message: string; openSettings?: boolean }
  | { kind: 'locked'; until: Date };

export default function VerifyScreen() {
  const { type } = useLocalSearchParams<{ type?: string }>();
  const { state } = useSession();
  if (state.status !== 'signedIn' || (type !== 'clock-in' && type !== 'clock-out')) {
    return (
      <Centered>
        <Button label="Back" onPress={() => router.back()} />
      </Centered>
    );
  }
  return <Verify type={type} employee={state.employee} token={state.token} />;
}

function Verify({ type, employee, token }: { type: ClockType; employee: Employee; token: string }) {
  const { handleUnauthorized } = useSession();
  const reference = useReferenceFace(employee.attendanceImageUrl, token);
  const [phase, setPhase] = useState<Phase>({ kind: 'checkingLock' });
  const [lastScore, setLastScore] = useState<number | null>(null); // dev builds only
  // In a ref, not state: FaceCapture may call an onCaptured from an earlier render.
  const matchedRef = useRef(0);

  // Failed tries are stored per employee, so leaving this screen doesn't reset them.
  useEffect(() => {
    let live = true;
    getLockedUntil(employee.id).then((until) => {
      if (live) setPhase(until ? { kind: 'locked', until } : { kind: 'capture', matched: 0 });
    });
    return () => {
      live = false;
    };
  }, [employee.id]);

  // Start the GPS as soon as the screen opens, so a good fix is ready by the time the face matches.
  const location = useRef<Promise<Fix> | null>(null);
  const startLocation = () => {
    const p = getAccurateLocation();
    p.catch(() => {}); // Handled when awaited in submitClock.
    location.current = p;
    return p;
  };
  useEffect(() => {
    startLocation();
  }, []);

  async function submitClock() {
    setPhase({ kind: 'clocking' });
    let fix: Fix;
    try {
      fix = await (location.current ?? startLocation());
    } catch (e) {
      location.current = null; // Ask again on "Try again".
      setPhase({
        kind: 'apiError',
        message: e instanceof Error ? e.message : 'Could not get your location.',
        openSettings: e instanceof LocationError && e.openSettings,
      });
      return;
    }
    try {
      const message = await clockEmployee(token, employee, type, fix);
      setPhase({ kind: 'success', at: new Date(), message });
    } catch (e) {
      if (e instanceof UnauthorizedError) return handleUnauthorized();
      location.current = null; // A fresh fix on retry, in case this one was too coarse.
      setPhase({ kind: 'apiError', message: e instanceof Error ? e.message : String(e) });
    }
  }

  async function onCaptured(uri: string) {
    if (reference.status !== 'ready') return;
    const matched = matchedRef.current;
    let score: number;
    let same: boolean;
    try {
      const probe = await prepareFace(uri);
      const [embedding] = await getEmbeddings(reference.model, [probe.tensor]);
      ({ score, same } = isSamePerson(embedding, reference.reference.embedding));
    } catch (e) {
      // A bad photo (no face, two faces…) isn't counted as a failed try.
      setPhase({ kind: 'capture', matched, message: e instanceof FaceError ? e.message : 'Something went wrong. Try again.' });
      if (!(e instanceof FaceError)) console.error(e);
      return;
    }
    if (__DEV__) {
      console.log(`[attendance] similarity ${score.toFixed(3)} (threshold ${MATCH_THRESHOLD})`);
      setLastScore(score);
    }

    if (same) {
      matchedRef.current = matched + 1;
      if (matched + 1 < MATCHES_NEEDED) {
        setPhase({ kind: 'capture', matched: matched + 1, message: 'Face matched. Blink once more to confirm.' });
        return;
      }
      matchedRef.current = 0;
      await resetFailures(employee.id);
      await submitClock();
      return;
    }
    matchedRef.current = 0;
    const { left, lockedUntil } = await recordFailure(employee.id);
    if (lockedUntil) {
      setPhase({ kind: 'locked', until: lockedUntil });
    } else {
      setPhase({ kind: 'capture', matched: 0, message: `Face didn't match. ${left} ${left === 1 ? 'try' : 'tries'} left.` });
    }
  }

  if (phase.kind === 'success') {
    return (
      <SafeAreaView style={[ui.screen, ui.centered]}>
        <Text style={styles.bigIcon}>✅</Text>
        <Text style={ui.title}>{type === 'clock-in' ? 'Clocked in' : 'Clocked out'}</Text>
        <Text style={ui.body}>{timeOf(phase.at)}</Text>
        {phase.message && <Text style={ui.body}>{phase.message}</Text>}
        <View style={ui.actions}>
          <Button label="Done" onPress={() => router.back()} />
        </View>
      </SafeAreaView>
    );
  }

  if (phase.kind === 'apiError') {
    return (
      <SafeAreaView style={[ui.screen, ui.centered]}>
        <Text style={ui.title}>Face matched, but {LABEL[type].toLowerCase()} failed</Text>
        <Text style={ui.error}>{phase.message}</Text>
        <View style={ui.actions}>
          {phase.openSettings && <Button label="Open Settings" onPress={openAppSettings} />}
          <Button label="Try again" onPress={submitClock} secondary={phase.openSettings} />
          <Button label="Back" onPress={() => router.back()} secondary />
        </View>
      </SafeAreaView>
    );
  }

  if (phase.kind === 'locked') {
    return (
      <SafeAreaView style={[ui.screen, ui.centered]}>
        <Text style={ui.title}>Too many failed face checks</Text>
        <Text style={ui.body}>Try again at {timeOf(phase.until)}.</Text>
        <Text style={ui.body}>
          Use good light and face the camera. If it keeps failing, ask HR to update your attendance photo.
        </Text>
        <View style={ui.actions}>
          <Button label="Back" onPress={() => router.back()} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={ui.screen}>
      <Text style={ui.title}>{LABEL[type]}</Text>
      <Text style={ui.body}>Look at the camera and blink when asked.</Text>
      {phase.kind === 'checkingLock' ? (
        <View style={[styles.placeholder, ui.centered]}>
          <ActivityIndicator color="#fff" />
        </View>
      ) : reference.status === 'ready' ? (
        <FaceCapture
          active={phase.kind === 'capture'}
          onCaptured={onCaptured}
          busyText={phase.kind === 'clocking' ? `${LABEL[type]}…` : 'Checking your face…'}
        />
      ) : (
        <View style={[styles.placeholder, ui.centered]}>
          {reference.status === 'loading' ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={ui.error}>{reference.error}</Text>
          )}
        </View>
      )}
      {phase.kind === 'capture' && phase.message && (
        <Text style={phase.matched > 0 ? ui.body : ui.error}>{phase.message}</Text>
      )}
      {__DEV__ && lastScore !== null && (
        <Text style={styles.devScore}>
          [dev] score {lastScore.toFixed(3)} / threshold {MATCH_THRESHOLD}
        </Text>
      )}
      {phase.kind === 'clocking' && (
        <View style={styles.clocking}>
          <ActivityIndicator color={palette.muted} />
          <Text style={ui.body}>Face matched. Getting your location and recording {LABEL[type].toLowerCase()}…</Text>
        </View>
      )}
      <View style={ui.actions}>
        <Button label="Cancel" onPress={() => router.back()} secondary disabled={phase.kind === 'clocking'} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  bigIcon: { fontSize: 56 },
  placeholder: { flex: 1, borderRadius: 24, backgroundColor: '#000' },
  clocking: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  devScore: { color: '#f5c542', fontSize: 13, textAlign: 'center', fontVariant: ['tabular-nums'] },
});
