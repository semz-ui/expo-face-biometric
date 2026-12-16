import { Asset } from 'expo-asset';
import { useEffect, useState } from 'react';
import { loadTensorflowModel, type TensorflowModel, type TensorflowPlugin } from 'react-native-fast-tflite';

import { l2Normalize } from './compare';

// MobileFaceNet (MIT, github.com/syaringan357/Android-MobileFaceNet-MTCNN-FaceAntiSpoofing)
// input: float32 [2, 112, 112, 3], output: float32 [2, 192]
// eslint-disable-next-line @typescript-eslint/no-require-imports
const MODEL = require('../../assets/models/mobilefacenet.tflite');

let modelPromise: Promise<TensorflowModel> | null = null;

/**
 * Loads the model once per app run.
 *
 * fast-tflite's Android loader can only read URLs, but release builds pack
 * assets as raw resources (no URL), so passing `require(...)` straight to it
 * fails there. expo-asset copies the model to a local file first, and the
 * model is loaded from that file:// URL on every platform and build type.
 */
function loadFaceModel(): Promise<TensorflowModel> {
  modelPromise ??= (async () => {
    const asset = await Asset.fromModule(MODEL).downloadAsync();
    if (!asset.localUri) throw new Error('Face model file is not available on this device');
    return loadTensorflowModel({ url: asset.localUri }, []);
  })().catch((e) => {
    modelPromise = null; // allow a retry on the next mount
    throw e;
  });
  return modelPromise;
}

export function useFaceModel(): TensorflowPlugin {
  const [state, setState] = useState<TensorflowPlugin>({ model: undefined, state: 'loading' });
  useEffect(() => {
    let active = true;
    loadFaceModel().then(
      (model) => active && setState({ model, state: 'loaded' }),
      (error: unknown) =>
        active &&
        setState({ model: undefined, state: 'error', error: error instanceof Error ? error : new Error(String(error)) }),
    );
    return () => {
      active = false;
    };
  }, []);
  return state;
}

/** Runs the model on face tensors and returns one unit-length embedding per face. */
export async function getEmbeddings(model: TensorflowModel, tensors: Float32Array[]) {
  const input = model.inputs[0];
  const output = model.outputs[0];
  if (input.dataType !== 'float32') throw new Error(`Model input must be float32, got ${input.dataType}`);

  const batch = input.shape[0] || 1;
  const perFace = input.shape.slice(1).reduce((a, b) => a * b, 1);
  const dims = output.shape[output.shape.length - 1];

  const embeddings: Float32Array[] = [];
  for (let start = 0; start < tensors.length; start += batch) {
    const buf = new Float32Array(batch * perFace); // unused slots stay zero
    const chunk = tensors.slice(start, start + batch);
    chunk.forEach((t, i) => {
      if (t.length !== perFace) throw new Error(`Face tensor has ${t.length} values, model wants ${perFace}`);
      buf.set(t, i * perFace);
    });
    const [out] = await model.run([buf.buffer]);
    const values = new Float32Array(out);
    chunk.forEach((_, i) => embeddings.push(l2Normalize(values.slice(i * dims, (i + 1) * dims))));
  }
  return embeddings;
}
