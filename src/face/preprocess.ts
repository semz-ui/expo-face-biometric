import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import UPNG from 'upng-js';

import type { Face, Point } from './types';

export const FACE_SIZE = 112;

export type Photo = { uri: string; width: number; height: number };
export type FaceCrop = { uri: string; rgba: Uint8Array };

/**
 * Re-encodes a camera photo so the pixels are upright (EXIF rotation applied)
 * and not too large. Face detection then runs on this file, so its coordinates
 * match the pixels we crop.
 */
export async function normalizePhoto(uri: string, maxWidth = 1080): Promise<Photo> {
  const ctx = ImageManipulator.manipulate(uri);
  ctx.resize({ width: maxWidth });
  const img = await ctx.renderAsync();
  const saved = await img.saveAsync({ format: SaveFormat.JPEG, compress: 0.95 });
  return { uri: saved.uri, width: saved.width, height: saved.height };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

/** Square crop centered on (cx, cy), clipped to the image bounds. */
function squareAround(cx: number, cy: number, side: number, w: number, h: number) {
  const x0 = clamp(Math.round(cx - side / 2), 0, w - 1);
  const y0 = clamp(Math.round(cy - side / 2), 0, h - 1);
  const x1 = clamp(Math.round(cx + side / 2), x0 + 1, w);
  const y1 = clamp(Math.round(cy + side / 2), y0 + 1, h);
  return { originX: x0, originY: y0, width: x1 - x0, height: y1 - y0 };
}

/** Eye centers ordered left-to-right in the image, or null if either is missing. */
function eyesOf(face: Face): [Point, Point] | null {
  const l = face.leftEye;
  const r = face.rightEye;
  if (!l || !r) return null;
  return l.x < r.x ? [l, r] : [r, l];
}

/**
 * Standard 112×112 face template the model family is trained on (InsightFace/ArcFace
 * alignment): eye midpoint about 46% from the top, eyes about 35 px apart.
 */
const TEMPLATE_SIDE_PER_EYE_DISTANCE = 112 / 35.2;
const TEMPLATE_EYE_Y = 51.6 / 112;

/**
 * Crops the face, rotates it so the eyes are level, resizes it to 112×112
 * and returns its RGBA pixels (plus a PNG uri for previews).
 *
 * With both eyes found, the crop is placed from the eyes, so ML Kit (Android) and
 * Apple Vision (iOS) give the same crop even though their face boxes differ.
 * Without eyes it falls back to the detector's face box.
 */
export async function cropAlignFace(photo: Photo, face: Face): Promise<FaceCrop> {
  const eyes = eyesOf(face);
  let cx: number;
  let cy: number;
  let side: number;
  let angle = 0;
  if (eyes) {
    const [a, b] = eyes;
    angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    side = Math.hypot(b.x - a.x, b.y - a.y) * TEMPLATE_SIDE_PER_EYE_DISTANCE;
    // The crop center sits below the eye midpoint, along the face's own vertical axis.
    const down = (0.5 - TEMPLATE_EYE_Y) * side;
    const rad = (angle * Math.PI) / 180;
    cx = (a.x + b.x) / 2 - Math.sin(rad) * down;
    cy = (a.y + b.y) / 2 + Math.cos(rad) * down;
  } else {
    const { frame } = face;
    cx = frame.left + frame.width / 2;
    cy = frame.top + frame.height / 2;
    side = Math.max(frame.width, frame.height) * 1.1;
  }

  // 1. Loose crop with room to rotate without cutting into the face.
  const loose = squareAround(cx, cy, side * 1.5, photo.width, photo.height);
  const ctx1 = ImageManipulator.manipulate(photo.uri);
  ctx1.crop(loose);
  if (Math.abs(angle) > 1) ctx1.rotate(-angle);
  const rotated = await ctx1.renderAsync();

  // 2. Where the crop center ended up after rotating about the loose crop's center.
  const t = (-angle * Math.PI) / 180;
  const dx = cx - loose.originX - loose.width / 2;
  const dy = cy - loose.originY - loose.height / 2;
  const ncx = rotated.width / 2 + dx * Math.cos(t) - dy * Math.sin(t);
  const ncy = rotated.height / 2 + dx * Math.sin(t) + dy * Math.cos(t);

  // 3. Tight crop around the face, resized to the model input.
  const ctx2 = ImageManipulator.manipulate(rotated);
  ctx2.crop(squareAround(ncx, ncy, side, rotated.width, rotated.height));
  ctx2.resize({ width: FACE_SIZE, height: FACE_SIZE });
  const final = await (await ctx2.renderAsync()).saveAsync({ format: SaveFormat.PNG });

  const png = UPNG.decode(await new File(final.uri).arrayBuffer());
  if (png.width !== FACE_SIZE || png.height !== FACE_SIZE) {
    throw new Error(`Unexpected face crop size ${png.width}×${png.height}`);
  }
  const rgba = new Uint8Array(UPNG.toRGBA8(png)[0]);
  return { uri: final.uri, rgba };
}

/** RGBA bytes → float RGB tensor (HWC), normalized to roughly [-1, 1]. */
export function toTensor(rgba: Uint8Array): Float32Array {
  const pixels = rgba.length / 4;
  const out = new Float32Array(pixels * 3);
  for (let i = 0; i < pixels; i++) {
    out[i * 3] = (rgba[i * 4] - 127.5) / 128;
    out[i * 3 + 1] = (rgba[i * 4 + 1] - 127.5) / 128;
    out[i * 3 + 2] = (rgba[i * 4 + 2] - 127.5) / 128;
  }
  return out;
}
