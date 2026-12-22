export type UploadKind = 'receipt' | 'logo';

const MB = 1024 * 1024;
export const UPLOAD_LIMITS = {
  receipt: { maxBytes: 10 * MB, types: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] },
  logo: { maxBytes: 2 * MB, types: ['image/jpeg', 'image/png', 'image/webp'] },
  dailyBytes: 50 * MB,
  dailyCount: 30
} as const;

export const MIN_PASSWORD_LENGTH = 12;
