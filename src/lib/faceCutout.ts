// FR-57a: turns a photo into a head cutout with a transparent background, so
// it sits on the character's sweater like the animal heads do.
//
// Two small MediaPipe models run on the phone (self-hosted in /public/mediapipe,
// loaded only when someone picks a photo):
//   1. a face detector finds the largest face (bounding box);
//   2. a selfie segmenter gives a per-pixel "person" confidence.
// We crop a square around the face (scaled so the face fills about 55 % of
// the width), make everything that isn't person transparent, keep only an oval
// around the head (no shoulders, hands or neighbours) and fade out below the chin.
// No face, a failed mask or an old phone → null, and the caller uses the plain
// round photo instead.

import type { FaceDetector, ImageSegmenter } from "@mediapipe/tasks-vision";

const BASE = "/mediapipe";

/** Output size in px. */
export const CUTOUT_SIZE = 320;
/** Square side = face width × FRAME. Smaller = bigger face. */
const FRAME = 1.8;
/** Where the face centre lands in the output (fractions of the side). */
const FACE_X = 0.5;
const FACE_Y = 0.66;
/** Largest side the models see; enough detail, fast on phones. */
const WORK_SIZE = 768;

type Models = { detector: FaceDetector; segmenter: ImageSegmenter };
let models: Promise<Models> | null = null;

function loadModels(): Promise<Models> {
  if (!models) {
    models = (async () => {
      const { FilesetResolver, FaceDetector, ImageSegmenter } = await import("@mediapipe/tasks-vision");
      const fileset = await FilesetResolver.forVisionTasks(BASE);
      const [detector, segmenter] = await Promise.all([
        FaceDetector.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: `${BASE}/face_detector.tflite`, delegate: "CPU" },
          runningMode: "IMAGE",
          minDetectionConfidence: 0.5,
        }),
        ImageSegmenter.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: `${BASE}/selfie_segmenter.tflite`, delegate: "CPU" },
          runningMode: "IMAGE",
          outputConfidenceMasks: true,
          outputCategoryMask: false,
        }),
      ]);
      return { detector, segmenter };
    })();
    // A failed load (offline, old browser) may be retried with the next photo.
    models.catch(() => {
      models = null;
    });
  }
  return models;
}

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (edge0: number, edge1: number, x: number) => {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};

/** The image scaled down to at most WORK_SIZE, on a canvas the models can read. */
function workCanvas(img: HTMLImageElement): HTMLCanvasElement {
  const scale = Math.min(1, WORK_SIZE / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.naturalWidth * scale);
  canvas.height = Math.round(img.naturalHeight * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no_canvas");
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Returns a transparent PNG of the head, or null if no usable face was found. */
export async function faceCutout(img: HTMLImageElement): Promise<Blob | null> {
  const { detector, segmenter } = await loadModels();
  const src = workCanvas(img);
  const W = src.width;
  const H = src.height;

  // 1. Largest face.
  const faces = detector.detect(src).detections.flatMap((d) => (d.boundingBox ? [d.boundingBox] : []));
  if (faces.length === 0) return null;
  const face = faces.reduce((a, b) => (b.width * b.height > a.width * a.height ? b : a));
  if (face.width < 24) return null; // a tiny face would be a blurry blob

  // 2. Person confidence per pixel (the last mask is "person" for the selfie model).
  const result = segmenter.segment(src);
  const masks = result.confidenceMasks ?? [];
  const maskObj = masks[masks.length - 1];
  if (!maskObj) return null;
  const mask = maskObj.getAsFloat32Array().slice();
  const mw = maskObj.width;
  const mh = maskObj.height;
  result.close();
  const personAt = (x: number, y: number) => {
    const mx = Math.min(mw - 1, Math.max(0, Math.floor((x / W) * mw)));
    const my = Math.min(mh - 1, Math.max(0, Math.floor((y / H) * mh)));
    return mask[my * mw + mx];
  };

  // Sanity check: the face itself must be "person", otherwise the mask is junk.
  let inside = 0;
  let samples = 0;
  for (let y = face.originY + face.height * 0.2; y < face.originY + face.height * 0.8; y += face.height / 10) {
    for (let x = face.originX + face.width * 0.2; x < face.originX + face.width * 0.8; x += face.width / 10) {
      inside += personAt(x, y);
      samples++;
    }
  }
  if (samples === 0 || inside / samples < 0.5) return null;

  // 3. Square crop around the face.
  const fcx = face.originX + face.width / 2;
  const fcy = face.originY + face.height / 2;
  const side = face.width * FRAME;
  const left = fcx - FACE_X * side;
  const top = fcy - FACE_Y * side;

  const out = document.createElement("canvas");
  out.width = CUTOUT_SIZE;
  out.height = CUTOUT_SIZE;
  const octx = out.getContext("2d");
  if (!octx) throw new Error("no_canvas");
  octx.imageSmoothingQuality = "high";
  // Draw from the full-resolution image for sharpness.
  const k = img.naturalWidth / W;
  octx.drawImage(img, left * k, top * k, side * k, side * k, 0, 0, CUTOUT_SIZE, CUTOUT_SIZE);

  // 4. Alpha = person mask × head oval × fade below the chin.
  const data = octx.getImageData(0, 0, CUTOUT_SIZE, CUTOUT_SIZE);
  const px = data.data;
  const chin = face.originY + face.height; // source px
  const rx = face.width * 0.95; // hair at the sides
  const rxDown = face.width * 0.62; // narrower under the eyes: no shoulders
  const ryUp = face.height * 1.7; // hair on top
  const ryDown = face.height * 0.85; // closes the oval under the chin
  for (let oy = 0; oy < CUTOUT_SIZE; oy++) {
    const sy = top + ((oy + 0.5) / CUTOUT_SIZE) * side;
    const below = smooth(chin - face.height * 0.04, chin + face.height * 0.12, sy); // 0 above chin → 1 under it
    for (let ox = 0; ox < CUTOUT_SIZE; ox++) {
      const i = (oy * CUTOUT_SIZE + ox) * 4;
      const sx = left + ((ox + 0.5) / CUTOUT_SIZE) * side;
      if (sx < 0 || sy < 0 || sx >= W || sy >= H) {
        px[i + 3] = 0;
        continue;
      }
      const dx = (sx - fcx) / (sy < fcy ? rx : rxDown);
      const dy = sy < fcy ? (fcy - sy) / ryUp : (sy - fcy) / ryDown;
      const oval = 1 - smooth(0.85, 1.05, Math.hypot(dx, dy));
      const person = smooth(0.25, 0.65, personAt(sx, sy));
      px[i + 3] = Math.round(255 * person * oval * (1 - below));
    }
  }
  octx.putImageData(data, 0, 0);

  return await new Promise<Blob>((resolve, reject) =>
    out.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("encode_failed"))), "image/png"),
  );
}
