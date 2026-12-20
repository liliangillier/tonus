import { beforeAll, describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from './password';

describe('password hashing', () => {
  let hash: string;
  beforeAll(async () => {
    hash = await hashPassword('un mot de passe solide');
  });

  it('produces a salted scrypt hash without any $ (safe in a Docker .env)', async () => {
    expect(hash).toMatch(/^scrypt:131072:8:1:[\w-]+:[\w-]+$/);
    expect(hash).not.toContain('$');
    expect(await hashPassword('un mot de passe solide')).not.toBe(hash);
  });

  it('accepts the right password', async () => {
    expect(await verifyPassword('un mot de passe solide', hash)).toBe(true);
  });

  it('rejects a wrong password', async () => {
    expect(await verifyPassword('un mot de passe faux', hash)).toBe(false);
  });

  it('still accepts the older $-separated format', async () => {
    expect(await verifyPassword('un mot de passe solide', hash.replaceAll(':', '$'))).toBe(true);
  });

  it('rejects a malformed stored hash', async () => {
    expect(await verifyPassword('x', 'scrypt$1$2')).toBe(false);
    expect(await verifyPassword('x', 'bcrypt$a$b$c$d$e')).toBe(false);
  });
});
