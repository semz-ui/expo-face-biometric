import { detectSingleFace } from './detect';
import { cropAlignFace, normalizePhoto, toTensor, type FaceCrop } from './preprocess';

export { FaceError } from './detect';
export { isSamePerson, MATCH_THRESHOLD } from './compare';
export { getEmbeddings, useFaceModel } from './embed';

/** Photo uri → upright photo → single face → aligned 112×112 crop and tensor. */
export async function prepareFace(photoUri: string): Promise<FaceCrop & { tensor: Float32Array }> {
  const photo = await normalizePhoto(photoUri);
  const face = await detectSingleFace(photo.uri);
  const crop = await cropAlignFace(photo, face);
  return { ...crop, tensor: toTensor(crop.rgba) };
}
