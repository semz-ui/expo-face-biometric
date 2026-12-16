import './random-polyfill';

import CryptoJS from 'crypto-js';

import { getApiKeys } from './config';

export type EncryptedBody = { encrypted: string; mobile: true };

/**
 * Same as the other taxit apps' `encryptReqBody`: AES (CryptoJS passphrase mode)
 * with the backend private key, then the OpenSSL-format base64 output re-encoded as hex.
 */
export function encryptReqBody(data: unknown): EncryptedBody {
  const { privateKey, publicKey } = getApiKeys();
  const value = CryptoJS.enc.Utf8.parse(JSON.stringify(data));
  const encrypted = CryptoJS.AES.encrypt(value, privateKey, {
    // Kept to match the other apps. In passphrase mode CryptoJS derives its own IV, so this has no effect.
    iv: publicKey as unknown as CryptoJS.lib.WordArray,
  }).toString();
  const hex = CryptoJS.enc.Base64.parse(encrypted).toString(CryptoJS.enc.Hex);
  return { encrypted: hex, mobile: true };
}
