import { collection, doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { ref, uploadBytes } from 'firebase/storage';
import { db, storage } from './firebase';

export type UploadKind = 'receipt' | 'logo';

const MB = 1024 * 1024;
export const UPLOAD_LIMITS = {
  receipt: { maxBytes: 10 * MB, types: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] },
  logo: { maxBytes: 2 * MB, types: ['image/jpeg', 'image/png', 'image/webp'] },
  dailyBytes: 50 * MB,
  dailyCount: 30
} as const;

const MAX_EDGE = 2000;

export class UploadError extends Error {}

const currentDay = () => String(Math.floor(Date.now() / 86400000));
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

export async function uploadFile(clubId: string, kind: UploadKind, file: File, uid: string): Promise<string> {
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

  const base = `clubs/${clubId}`;
  const day = currentDay();
  const id = doc(collection(db, `${base}/uploads`)).id;
  await runTransaction(db, async (tx) => {
    const quotaRef = doc(db, `${base}/uploadQuota/${day}`);
    const quota = await tx.get(quotaRef);
    const bytes = (quota.data()?.bytes ?? 0) + blob.size;
    const count = (quota.data()?.count ?? 0) + 1;
    if (bytes > UPLOAD_LIMITS.dailyBytes || count > UPLOAD_LIMITS.dailyCount) {
      throw new UploadError(`Das Tageslimit von ${UPLOAD_LIMITS.dailyCount} Dateien bzw. ${megabytes(UPLOAD_LIMITS.dailyBytes)} MB ist erreicht. Bitte morgen wieder versuchen.`);
    }
    tx.set(quotaRef, { bytes, count, lastUploadId: id });
    tx.set(doc(db, `${base}/uploads/${id}`), { kind, size: blob.size, contentType, day, createdAt: serverTimestamp(), createdBy: uid });
  });

  const path = `${base}/${kind === 'logo' ? 'logo' : 'receipts'}/${id}`;
  await uploadBytes(ref(storage, path), blob, { contentType, cacheControl: 'private, max-age=31536000, immutable' });
  return path;
}
