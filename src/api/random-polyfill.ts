// crypto-js needs a secure random source (for the AES salt) and looks for
// globalThis.crypto when it loads. React Native doesn't always provide one,
// so expo-crypto fills in. Import this module before crypto-js.
import { getRandomValues } from 'expo-crypto';

const g = globalThis as { crypto?: Partial<Crypto> };
if (typeof g.crypto?.getRandomValues !== 'function') {
  g.crypto = { ...g.crypto, getRandomValues: getRandomValues as Crypto['getRandomValues'] };
}
