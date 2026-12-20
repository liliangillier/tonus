import type { Backup } from '../data/backup';

/**
 * End-to-end encryption of the backups. The key is derived on the phone from a passphrase
 * that never leaves it (PBKDF2-SHA-256, then AES-256-GCM): the server only ever stores
 * ciphertext it cannot read.
 */
export interface EncryptedBackup {
  format: 'tonus-backup-encrypted';
  version: 1;
  kdf: { name: 'PBKDF2'; hash: 'SHA-256'; iterations: number; salt: string };
  iv: string;
  data: string;
}

/** OWASP's recommendation for PBKDF2-SHA-256. About half a second on a phone. */
export const PBKDF2_ITERATIONS = 600_000;

/** What the phone keeps to encrypt without asking the passphrase each time. */
export interface BackupKey {
  /** Non-extractable: usable for encryption, never readable, even by the app. */
  key: CryptoKey;
  salt: string;
  iterations: number;
}

export class DecryptError extends Error {}

const toBase64 = (bytes: Uint8Array) => {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
};

const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function deriveKey(passphrase: string, salt: Uint8Array, iterations: number) {
  const material = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase.normalize('NFC')),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/** A new key from a new passphrase, with a fresh random salt. */
export async function createBackupKey(
  passphrase: string,
  iterations = PBKDF2_ITERATIONS,
): Promise<BackupKey> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { key: await deriveKey(passphrase, salt, iterations), salt: toBase64(salt), iterations };
}

export async function encryptBackup(backup: Backup, { key, salt, iterations }: BackupKey) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = new TextEncoder().encode(JSON.stringify(backup));
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain));
  return {
    format: 'tonus-backup-encrypted',
    version: 1,
    kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations, salt },
    iv: toBase64(iv),
    data: toBase64(cipher),
  } satisfies EncryptedBackup;
}

/**
 * Decrypts with the passphrase. Also returns the key, so that the phone can keep backing
 * up after a restore without asking again.
 */
export async function decryptBackup(
  envelope: EncryptedBackup,
  passphrase: string,
): Promise<{ text: string; key: BackupKey }> {
  const { salt, iterations } = envelope.kdf;
  const key = await deriveKey(passphrase, fromBase64(salt), iterations);
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(envelope.iv) },
      key,
      fromBase64(envelope.data),
    );
    return { text: new TextDecoder().decode(plain), key: { key, salt, iterations } };
  } catch {
    throw new DecryptError('Phrase secrète incorrecte.');
  }
}

/** Fingerprint of the data (not of the export time): unchanged data is not sent again. */
export async function fingerprint(backup: Backup) {
  const bytes = new TextEncoder().encode(JSON.stringify({ ...backup, exportedAt: '' }));
  return toBase64(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));
}
