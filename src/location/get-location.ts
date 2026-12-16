import * as Location from 'expo-location';
import { Linking, Platform } from 'react-native';

export type Fix = { latitude: number; longitude: number; accuracy: number };

export class LocationError extends Error {
  constructor(
    message: string,
    /** True when the fix is to open the app's settings (permission permanently denied). */
    readonly openSettings = false,
  ) {
    super(message);
  }
}

/** Stop as soon as the GPS is at least this good (metres). */
const GOOD_ENOUGH_M = 20;
/** Then settle for the best fix seen within this time. */
const MAX_WAIT_MS = 20_000;

/**
 * Gets a GPS fix for clocking in. Asks for permission, asks Android to switch on
 * high-accuracy location if it is off, then watches the GPS and keeps the most
 * accurate reading: the first fix is often a coarse network one.
 */
export async function getAccurateLocation(): Promise<Fix> {
  const perm = await Location.requestForegroundPermissionsAsync();
  if (!perm.granted) {
    throw new LocationError(
      perm.canAskAgain
        ? 'Location permission is needed to clock in.'
        : 'Location is turned off for this app. Allow it in Settings to clock in.',
      !perm.canAskAgain,
    );
  }
  if (Platform.OS === 'android' && perm.android?.accuracy === 'coarse') {
    throw new LocationError('Precise location is needed to clock in. Allow "precise" location in Settings.', true);
  }

  if (Platform.OS === 'android') {
    // Shows the system "Turn on location / improve accuracy" dialog. Rejects if the user says no.
    try {
      await Location.enableNetworkProviderAsync();
    } catch {
      // Carry on: the GPS may still work, and the check below catches location being fully off.
    }
  }
  if (!(await Location.hasServicesEnabledAsync())) {
    throw new LocationError('Turn on Location (GPS) on your phone to clock in.');
  }

  return new Promise<Fix>((resolve, reject) => {
    let best: Fix | undefined;
    let done = false;
    let sub: Location.LocationSubscription | undefined;

    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      sub?.remove();
      if (best) resolve(best);
      else reject(new LocationError('Could not get your location. Move to an open area or near a window and try again.'));
    };
    const timer = setTimeout(finish, MAX_WAIT_MS);

    Location.watchPositionAsync(
      { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 0 },
      ({ coords, mocked }) => {
        if (mocked) {
          done = true;
          clearTimeout(timer);
          sub?.remove();
          reject(new LocationError('A fake (mock) location was detected. Turn off mock location apps to clock in.'));
          return;
        }
        if (coords.accuracy == null) return;
        if (!best || coords.accuracy < best.accuracy) {
          best = { latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy };
        }
        if (best.accuracy <= GOOD_ENOUGH_M) finish();
      },
      () => finish(),
    ).then(
      (s) => {
        sub = s;
        if (done) s.remove();
      },
      () => finish(),
    );
  });
}

export function openAppSettings() {
  void Linking.openSettings();
}
