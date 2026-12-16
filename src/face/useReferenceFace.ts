import { useEffect, useState } from 'react';
import type { TensorflowModel } from 'react-native-fast-tflite';

import { useFaceModel } from './embed';
import { loadReferenceFace, type ReferenceFace } from './reference';

export type ReferenceState =
  | { status: 'loading' }
  | { status: 'ready'; model: TensorflowModel; reference: ReferenceFace }
  | { status: 'error'; error: string; retry: () => void };

type Loaded = { key: string; result: { ok: true; reference: ReferenceFace } | { ok: false; error: string } };

/** The face model plus the employee's reference embedding, ready for comparisons. */
export function useReferenceFace(imageUrl: string, token: string): ReferenceState {
  const faceModel = useFaceModel();
  const model = faceModel.state === 'loaded' ? faceModel.model : undefined;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);
  const key = `${imageUrl}|${token}|${attempt}`;
  const retry = () => setAttempt((n) => n + 1);

  useEffect(() => {
    if (!model) return;
    let active = true;
    loadReferenceFace(imageUrl, token, model).then(
      (reference) => active && setLoaded({ key, result: { ok: true, reference } }),
      (e: unknown) =>
        active && setLoaded({ key, result: { ok: false, error: e instanceof Error ? e.message : String(e) } }),
    );
    return () => {
      active = false;
    };
  }, [model, imageUrl, token, key]);

  if (faceModel.state === 'error') {
    return { status: 'error', error: `Could not load the face model: ${faceModel.error.message}`, retry };
  }
  if (!model || loaded?.key !== key) return { status: 'loading' };
  return loaded.result.ok
    ? { status: 'ready', model, reference: loaded.result.reference }
    : { status: 'error', error: loaded.result.error, retry };
}
