/**
 * Cosine-similarity threshold for "same person".
 *
 * The model's reference code uses 0.6 (squared L2 < 0.8 on unit vectors), but a
 * relative passed at that level, so it is stricter here. 0.70 is a starting point:
 * calibrate it with real people using the dev build's score overlay on the verify
 * screen. Set it at least 0.05 above the highest score of someone matched against
 * another person's photo, as long as employees' own scores stay above it.
 */
export const MATCH_THRESHOLD = 0.7;

export function l2Normalize(v: Float32Array): Float32Array {
  let sum = 0;
  for (let i = 0; i < v.length; i++) sum += v[i] * v[i];
  const norm = Math.sqrt(sum) || 1e-10;
  const out = new Float32Array(v.length);
  for (let i = 0; i < v.length; i++) out[i] = v[i] / norm;
  return out;
}

export function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  if (a.length !== b.length) throw new Error('Embeddings have different sizes');
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1e-10);
}

export function isSamePerson(a: Float32Array, b: Float32Array, threshold = MATCH_THRESHOLD) {
  const score = cosineSimilarity(a, b);
  return { score, same: score >= threshold };
}
