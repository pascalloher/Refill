import { ref, uploadBytes } from 'firebase/storage';
import { announceUpload, type Ctx } from './actions';
import { storage } from './firebase';
import { UPLOAD_LIMITS, type UploadKind } from './limits';

const MB = 1024 * 1024;
const MAX_EDGE = 2000;

export class UploadError extends Error {}

const megabytes = (bytes: number) => (bytes / MB).toLocaleString('de-CH', { maximumFractionDigits: 1 });

async function reencode(file: File, kind: UploadKind): Promise<Blob> {
  if (!file.type.startsWith('image/')) return file;
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file); } catch { return file; }
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return file;
  const type = kind === 'logo' && file.type !== 'image/jpeg' ? 'image/png' : 'image/jpeg';
  if (type === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.82));
  return blob ?? file;
}

export async function uploadFile(ctx: Ctx, kind: UploadKind, file: File): Promise<string> {
  const limits = UPLOAD_LIMITS[kind];
  if (file.size > 40 * MB) throw new UploadError(`Die Datei ist zu gross (${megabytes(file.size)} MB).`);
  const blob = await reencode(file, kind);
  const contentType = blob.type || file.type;
  if (!(limits.types as readonly string[]).includes(contentType)) {
    throw new UploadError(kind === 'logo' ? 'Erlaubt sind PNG, JPEG oder WebP.' : 'Erlaubt sind Fotos (JPEG, PNG, WebP) oder PDF.');
  }
  if (blob.size > limits.maxBytes) {
    throw new UploadError(`Die Datei ist ${megabytes(blob.size)} MB gross, erlaubt sind höchstens ${megabytes(limits.maxBytes)} MB.`);
  }

  const id = await announceUpload(ctx, kind, blob.size, contentType);
  const path = `${ctx.base}/${kind === 'logo' ? 'logo' : 'receipts'}/${id}`;
  await uploadBytes(ref(storage, path), blob, { contentType, cacheControl: 'private, max-age=31536000, immutable' });
  return path;
}
