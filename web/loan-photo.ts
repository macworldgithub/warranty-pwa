import { readMedia } from './storage';

const KEEP = /^(data:image\/|https?:\/\/|\/uploads\/)/i;
const MAX_SIDE = 1600;
const MAX_CHARS = 1.3 * 1024 * 1024;

/**
 * Loan photos are sent to the backend as inline JPEG data, which the backend
 * saves as a file (the same way the portal sends them). The app holds captured
 * photos as local links (blob:, file:), so read the bytes and shrink to 1600px.
 * Photos that are already inline or already stored are returned unchanged.
 */
export async function loanPhotoDataUrl(uri?: string): Promise<string | undefined> {
  if (!uri) return undefined;
  if (KEEP.test(uri)) return uri;
  try {
    const bitmap = await createImageBitmap(await readMedia(uri));
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('no canvas');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    let result = canvas.toDataURL('image/jpeg', 0.82);
    for (const quality of [0.7, 0.55]) {
      if (result.length <= MAX_CHARS) break;
      result = canvas.toDataURL('image/jpeg', quality);
    }
    return result;
  } catch {
    throw new Error('A loan photo could not be read. Retake the photo and try again.');
  }
}
