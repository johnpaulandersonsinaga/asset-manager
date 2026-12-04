export const UPLOAD_LIMIT_BYTES = 5 * 1024 * 1024;

export const PICK_LIMIT_BYTES = 60 * 1024 * 1024;
const TARGET_BYTES = Math.floor(UPLOAD_LIMIT_BYTES * 0.9);
const MAX_SIDE = 2560;

async function decode(file: File): Promise<{ source: CanvasImageSource; w: number; h: number; close: () => void }> {
  if (typeof createImageBitmap === "function") {
    try {
      const bmp = await createImageBitmap(file);
      return { source: bmp, w: bmp.width, h: bmp.height, close: () => bmp.close() };
    } catch {

    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return { source: img, w: img.naturalWidth, h: img.naturalHeight, close: () => undefined };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

export interface ShrinkResult {
  file: File;
  shrunk: boolean;
  fromBytes: number;
}


export async function fitImageForUpload(file: File): Promise<ShrinkResult> {
  if (file.size <= UPLOAD_LIMIT_BYTES) return { file, shrunk: false, fromBytes: file.size };
  if (file.size > PICK_LIMIT_BYTES) {
    throw new Error("Image is too large (max 60 MB).");
  }
  if (file.type === "image/gif") {

    throw new Error("Animated GIFs must be under 5 MB. Use a JPEG, PNG or WebP for bigger images.");
  }
  let decoded;
  try {
    decoded = await decode(file);
  } catch {
    throw new Error("This image could not be read. Try a JPEG, PNG or WebP.");
  }
  try {
    const { source, w, h } = decoded;
    let scale = Math.min(1, MAX_SIDE / Math.max(w, h));
    for (let round = 0; round < 6; round++) {
      const cw = Math.max(1, Math.round(w * scale));
      const ch = Math.max(1, Math.round(h * scale));
      const canvas = document.createElement("canvas");
      canvas.width = cw;
      canvas.height = ch;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("This image could not be resized on this device.");
      ctx.drawImage(source, 0, 0, cw, ch);
      for (const q of [0.88, 0.78, 0.68, 0.58]) {
        let blob = await toBlob(canvas, "image/webp", q);
        if (!blob || blob.type !== "image/webp") blob = await toBlob(canvas, "image/jpeg", q);
        if (blob && blob.size <= TARGET_BYTES) {
          const ext = blob.type === "image/webp" ? "webp" : "jpg";
          const base = file.name.replace(/\.[^.]+$/, "") || "background";
          return {
            file: new File([blob], `${base}.${ext}`, { type: blob.type }),
            shrunk: true,
            fromBytes: file.size,
          };
        }
      }
      scale *= 0.75;
    }
    throw new Error("Could not shrink this image enough. Try a smaller one.");
  } finally {
    decoded.close();
  }
}
