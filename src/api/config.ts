import Constants from 'expo-constants';

export const API_BASE = 'https://api-thr.taxit.com.ng/api/v1';

/** Used only if the profile doesn't say which company is active. */
export const FALLBACK_COMPANY_ID = '69e73c4022fbe1449cd6e21e';

export const REQUEST_TIMEOUT_MS = 15_000;

type Extra = { backendPublicKey?: string; backendPrivateKey?: string };

/**
 * Backend keys, put into the build by app.config.ts from .env.local
 * (NEXT_PUBLIC_BACKEND_PUBLIC_KEY / NEXT_PUBLIC_BACKEND_PRIVATE_KEY).
 * The public key is sent as `x-api-key`; the private key encrypts request bodies.
 */
export function getApiKeys(): { publicKey: string; privateKey: string } {
  const extra = (Constants.expoConfig?.extra ?? {}) as Extra;
  if (!extra.backendPublicKey || !extra.backendPrivateKey) {
    throw new Error('This build is missing its API keys. Rebuild the app with .env.local present.');
  }
  return { publicKey: extra.backendPublicKey, privateKey: extra.backendPrivateKey };
}
