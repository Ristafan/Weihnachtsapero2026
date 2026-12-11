// Client-side photo preparation (FR-57): if a face is found, a transparent
// head cutout (PNG, FR-57a); otherwise a centered square crop, scaled to
// 320×320 JPEG (~20–40 KB). Small uploads keep the party WLAN happy, and the
// server only accepts images up to 400 KB anyway.

import { faceCutout } from "./faceCutout";

/** Cutouts above this size fall back to the round photo (server limit 400 KB). */
const MAX_CUTOUT_BYTES = 380_000;

const SIZE = 320;
const QUALITY = 0.85;

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("unreadable"));
    };
    img.src = url;
  });
}

/**
 * Returns a head cutout or a square JPEG. Browsers apply the camera's
 * EXIF orientation when drawing an <img>, so portrait photos stay upright;
 * iPhones hand HEIC photos over as JPEG when picked through a file input.
 */
export async function preparePhoto(file: File): Promise<{ blob: Blob; cutout: boolean }> {
  if (!file.type.startsWith("image/")) throw new Error("not_an_image");
  const img = await loadImage(file);
  try {
    const cutout = await faceCutout(img);
    if (cutout && cutout.size <= MAX_CUTOUT_BYTES) return { blob: cutout, cutout: true };
  } catch {
    // Models didn't load or crashed: the round photo still works.
  }
  return { blob: await squarePhoto(img), cutout: false };
}

/** Square JPEG of the image's centre. */
async function squarePhoto(img: HTMLImageElement): Promise<Blob> {
  const side = Math.min(img.naturalWidth, img.naturalHeight);
  if (side < 32) throw new Error("too_small");
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no_canvas");
  ctx.imageSmoothingQuality = "high";
  // Faces are usually in the upper half of a portrait photo: bias the crop upwards.
  const sx = (img.naturalWidth - side) / 2;
  const sy = img.naturalHeight > img.naturalWidth ? (img.naturalHeight - side) * 0.3 : (img.naturalHeight - side) / 2;
  ctx.drawImage(img, sx, sy, side, side, 0, 0, SIZE, SIZE);
  return await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("encode_failed"))), "image/jpeg", QUALITY),
  );
}

/**
 * Prepares and uploads a photo: asks the server for an upload URL, POSTs the
 * image, and hands the resulting storage id to `save`. Returns a German error
 * text or null on success.
 */
export async function uploadPhoto(
  file: File,
  getUploadUrl: () => Promise<{ ok: true; uploadUrl: string } | { ok: false; reason: string }>,
  save: (storageId: string, cutout: boolean) => Promise<{ ok: boolean; reason?: string }>,
): Promise<string | null> {
  let prepared: { blob: Blob; cutout: boolean };
  try {
    prepared = await preparePhoto(file);
  } catch {
    return "Dieses Bild können wir nicht lesen. Versuch ein anderes Foto.";
  }
  const url = await getUploadUrl();
  if (!url.ok) return "Hochladen ist gerade nicht möglich.";
  const response = await fetch(url.uploadUrl, { method: "POST", headers: { "Content-Type": prepared.blob.type }, body: prepared.blob });
  if (!response.ok) return "Hochladen hat nicht geklappt. Bitte nochmals versuchen.";
  const { storageId } = (await response.json()) as { storageId: string };
  const saved = await save(storageId, prepared.cutout);
  return saved.ok ? null : "Dieses Bild können wir nicht verwenden.";
}

/** Päckli photos (e.g. "guess the year"): longest edge ≤ 1600 px, JPEG. Server limit 2 MB. */
const LARGE_EDGE = 1600;

export async function prepareLargePhoto(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new Error("not_an_image");
  const img = await loadImage(file);
  const scale = Math.min(1, LARGE_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.naturalWidth * scale);
  canvas.height = Math.round(img.naturalHeight * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no_canvas");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("encode_failed"))), "image/jpeg", QUALITY),
  );
}
