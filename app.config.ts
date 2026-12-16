import type { ConfigContext, ExpoConfig } from 'expo/config';

// Expo CLI loads .env.local before evaluating this file. The keys are the same
// ones the taxit web app uses; they end up inside the app, as in the other mobile apps.
export default ({ config }: ConfigContext): ExpoConfig =>
  ({
    ...config,
    extra: {
      ...config.extra,
      backendPublicKey: process.env.NEXT_PUBLIC_BACKEND_PUBLIC_KEY,
      backendPrivateKey: process.env.NEXT_PUBLIC_BACKEND_PRIVATE_KEY,
    },
  }) as ExpoConfig;
