import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Platform } from 'react-native';

/**
 * - ready: precise permission granted and location services on
 * - needsPermission: not granted yet, can still ask
 * - blocked: denied for good, or only "approximate" allowed: fix it in Settings
 * - servicesOff: permission fine, but the phone's Location (GPS) is off
 */
export type LocationStatus = 'checking' | 'ready' | 'needsPermission' | 'blocked' | 'servicesOff';

async function readStatus(): Promise<LocationStatus> {
  const perm = await Location.getForegroundPermissionsAsync();
  if (!perm.granted) return perm.canAskAgain ? 'needsPermission' : 'blocked';
  if (Platform.OS === 'android' && perm.android?.accuracy === 'coarse') return 'blocked';
  return (await Location.hasServicesEnabledAsync()) ? 'ready' : 'servicesOff';
}

/** Location permission and GPS state, re-checked whenever the app comes back to the foreground. */
export function useLocationStatus() {
  const [status, setStatus] = useState<LocationStatus>('checking');

  const refresh = useCallback(async () => setStatus(await readStatus()), []);

  useEffect(() => {
    let live = true;
    const check = () => readStatus().then((s) => live && setStatus(s));
    void check();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void check());
    return () => {
      live = false;
      sub.remove();
    };
  }, []);

  /** Does whatever the current status needs: ask for permission, turn GPS on, or open Settings. */
  const enable = useCallback(async () => {
    const current = await readStatus();
    if (current === 'needsPermission') {
      await Location.requestForegroundPermissionsAsync();
    } else if (current === 'blocked') {
      await Linking.openSettings();
      return; // Re-checked when the user comes back from Settings.
    }
    if (Platform.OS === 'android') {
      // System "Turn on location / improve accuracy" dialog (only shown if needed). Rejects if declined.
      await Location.enableNetworkProviderAsync().catch(() => {});
    } else if (!(await Location.hasServicesEnabledAsync())) {
      // iOS has no in-app prompt for this; Location Services lives in Settings › Privacy.
      await Linking.openSettings();
    }
    await refresh();
  }, [refresh]);

  return { status, enable };
}
