import crypto from 'node:crypto';

const ALGO = 'aes-256-gcm';
const IV_BYTES = 12;
const TAG_BYTES = 16;

/** Encrypt binary/UTF-8 payloads (e.g., face/Re-ID embeddings) using AES-256-GCM. */
export function encryptVzBuffer(plain: Buffer, hexKey: string): Buffer {
  const key = Buffer.from(hexKey, 'hex');
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGO, key, iv);
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]);
}

/** Decrypt an AES-256-GCM encrypted buffer using the Verification Zone key. */
export function decryptVzBuffer(blob: Buffer, hexKey: string): Buffer {
  const key = Buffer.from(hexKey, 'hex');
  const iv = blob.subarray(0, IV_BYTES);
  const tag = blob.subarray(IV_BYTES, IV_BYTES + TAG_BYTES);
  const ciphertext = blob.subarray(IV_BYTES + TAG_BYTES);
  const decipher = crypto.createDecipheriv(ALGO, key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

export function encryptEmbedding(vec: number[], hexKey: string): Buffer {
  const json = Buffer.from(JSON.stringify(vec), 'utf8');
  return encryptVzBuffer(json, hexKey);
}

export function decryptEmbedding(blob: Buffer, hexKey: string): number[] {
  const json = decryptVzBuffer(blob, hexKey).toString('utf8');
  return JSON.parse(json) as number[];
}
