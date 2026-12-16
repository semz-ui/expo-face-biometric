import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { ClockType } from '@/api/attendance';
import { apiHeaders } from '@/api/client';
import type { Employee } from '@/api/types';
import { useSession } from '@/auth/session';
import { Button, palette, ui } from '@/components/ui-kit';
import { getLockedUntil } from '@/face/attempts';
import { useReferenceFace } from '@/face/useReferenceFace';
import { useLocationStatus, type LocationStatus } from '@/location/use-location-status';

export default function HomeScreen() {
  const { state, signOut, refreshProfile } = useSession();
  const [retrying, setRetrying] = useState(false);

  if (state.status === 'profileError') {
    return (
      <SafeAreaView style={[ui.screen, ui.centered]}>
        <Text style={ui.title}>Couldn&apos;t load your profile</Text>
        <Text style={ui.error}>{state.error}</Text>
        <View style={ui.actions}>
          <Button
            label="Try again"
            loading={retrying}
            onPress={async () => {
              setRetrying(true);
              await refreshProfile();
              setRetrying(false);
            }}
          />
          <Button label="Log out" onPress={signOut} secondary />
        </View>
      </SafeAreaView>
    );
  }
  if (state.status !== 'signedIn') return null;
  return <Home employee={state.employee} token={state.token} onSignOut={signOut} />;
}

function Home({ employee, token, onSignOut }: { employee: Employee; token: string; onSignOut: () => void }) {
  // Prepares the face model and reference embedding now, so the face check starts instantly.
  const reference = useReferenceFace(employee.attendanceImageUrl, token);
  const ready = reference.status === 'ready';

  const location = useLocationStatus();

  // Re-checked each time Home is shown again, e.g. after failed tries on the verify screen.
  const [lockedUntil, setLockedUntil] = useState<Date | null>(null);
  useFocusEffect(
    useCallback(() => {
      let live = true;
      let timer: ReturnType<typeof setTimeout> | undefined;
      getLockedUntil(employee.id).then((until) => {
        if (!live) return;
        setLockedUntil(until);
        // Unlock the buttons on time if the screen stays open.
        if (until) timer = setTimeout(() => live && setLockedUntil(null), until.getTime() - Date.now() + 500);
      });
      return () => {
        live = false;
        clearTimeout(timer);
      };
    }, [employee.id]),
  );
  const locked = lockedUntil !== null && lockedUntil > new Date();
  const [enabling, setEnabling] = useState(false);

  const clock = (type: ClockType) => router.push({ pathname: '/verify', params: { type } });

  return (
    <SafeAreaView style={ui.screen}>
      <View style={styles.profile}>
        <Image
          source={{ uri: employee.attendanceImageUrl, headers: apiHeaders(token) }}
          style={styles.photo}
          contentFit="cover"
          transition={150}
          accessibilityLabel="Your attendance photo"
        />
        <Text style={ui.title}>
          {employee.firstName} {employee.lastName}
        </Text>
        {(employee.designation || employee.staffId) && (
          <Text style={ui.body}>{[employee.designation, employee.staffId].filter(Boolean).join(' · ')}</Text>
        )}
      </View>

      <View style={styles.status}>
        {reference.status === 'loading' && (
          <>
            <ActivityIndicator color={palette.muted} />
            <Text style={ui.body}>Preparing face check…</Text>
          </>
        )}
        {reference.status === 'error' && (
          <>
            <Text style={ui.error}>{reference.error}</Text>
            <Button label="Try again" onPress={reference.retry} secondary />
          </>
        )}
      </View>

      <View style={styles.location}>
        <Text style={location.status === 'ready' ? styles.locationOk : ui.body}>{LOCATION_TEXT[location.status]}</Text>
        {LOCATION_BUTTON[location.status] && (
          <Button
            label={LOCATION_BUTTON[location.status]!}
            loading={enabling}
            secondary
            onPress={async () => {
              setEnabling(true);
              await location.enable();
              setEnabling(false);
            }}
          />
        )}
      </View>

      <View style={ui.actions}>
        {locked && (
          <Text style={ui.error}>
            Too many failed face checks. Try again at{' '}
            {lockedUntil.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.
          </Text>
        )}
        <Button label="Clock in" onPress={() => clock('clock-in')} disabled={!ready || locked} />
        <Button label="Clock out" onPress={() => clock('clock-out')} disabled={!ready || locked} />
        <Button label="Log out" onPress={onSignOut} secondary />
      </View>
    </SafeAreaView>
  );
}

const LOCATION_TEXT: Record<LocationStatus, string> = {
  checking: 'Checking location…',
  ready: '📍 Location (GPS) is on',
  needsPermission: 'Location is needed to clock in and out.',
  blocked: 'Precise location is off for this app. Turn it on in Settings.',
  servicesOff: "Your phone's Location (GPS) is off.",
};

const LOCATION_BUTTON: Record<LocationStatus, string | undefined> = {
  checking: undefined,
  ready: undefined,
  needsPermission: 'Allow location',
  blocked: 'Open Settings',
  servicesOff: 'Turn on GPS',
};

const styles = StyleSheet.create({
  profile: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  photo: { width: 140, height: 140, borderRadius: 70, backgroundColor: palette.surface, marginBottom: 8 },
  status: { minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 8 },
  location: { alignItems: 'center', gap: 8, marginBottom: 12 },
  locationOk: { color: palette.muted, fontSize: 14 },
});
