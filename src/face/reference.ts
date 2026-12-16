import { File, Paths } from 'expo-file-system';
import type { TensorflowModel } from 'react-native-fast-tflite';

import { apiHeaders } from '@/api/client';

import { getEmbeddings } from './embed';
import { prepareFace } from './index';
import { FaceError } from './types';

export type ReferenceFace = { embedding: Float32Array; cropUri: string };

/** One per session, in memory only: the embedding is biometric data and is never written to disk. */
let cache: { url: string; face: Promise<ReferenceFace> } | null = null;

export function clearReferenceFace() {
  cache = null;
}

/** Downloads the employee's attendance photo and turns it into a face embedding. */
export function loadReferenceFace(url: string, token: string, model: TensorflowModel): Promise<ReferenceFace> {
  if (cache?.url === url) return cache.face;
  const face = build(url, token, model);
  cache = { url, face };
  face.catch(() => {
    if (cache?.face === face) cache = null; // allow a retry
  });
  return face;
}

async function build(url: string, token: string, model: TensorflowModel): Promise<ReferenceFace> {
  const dest = new File(Paths.cache, `attendance-reference-${Date.now()}.jpg`);
  let file: File;
  try {
    // The photo lives on the API host, so send the login token in case it's protected.
    file = await File.downloadFileAsync(url, dest, { headers: apiHeaders(token), idempotent: true });
  } catch {
    throw new Error('Could not download your attendance photo. Check your connection and try again.');
  }
  try {
    const prepared = await prepareFace(file.uri);
    const [embedding] = await getEmbeddings(model, [prepared.tensor]);
    return { embedding, cropUri: prepared.uri };
  } catch (e) {
    if (e instanceof FaceError) {
      throw new FaceError("Your attendance photo can't be used for face checks. Ask HR to update it.");
    }
    throw e;
  } finally {
    try {
      file.delete();
    } catch {
      // already gone
    }
  }
}
