import { describe, expect, it } from 'vitest';
import { randomBytes } from 'node:crypto';
import { hashPassword, verifyPassword, encryptSecret, decryptSecret, sha256, newSessionToken } from '../lib/crypto.ts';
import { RateLimiter } from '../lib/ratelimit.ts';
import { str, password, email, num, oneOf, bool, HttpError, readJson } from '../lib/http.ts';
import { Readable } from 'node:stream';

describe('password hashing', () => {
  it('never stores the plaintext and verifies correctly', async () => {
    const { hash, salt } = await hashPassword('correct horse battery staple');
    expect(hash).not.toContain('correct');
    expect(hash).toHaveLength(128); // 64 bytes hex
    expect(await verifyPassword('correct horse battery staple', hash, salt)).toBe(true);
    expect(await verifyPassword('wrong password', hash, salt)).toBe(false);
  });

  it('uses a unique salt per hash', async () => {
    const a = await hashPassword('same password here');
    const b = await hashPassword('same password here');
    expect(a.salt).not.toBe(b.salt);
    expect(a.hash).not.toBe(b.hash);
  });
});

describe('token encryption at rest', () => {
  const key = randomBytes(32);

  it('round-trips a secret', () => {
    const secret = 'gho_exampletokenvalue123';
    const enc = encryptSecret(secret, key);
    expect(enc).not.toContain(secret);
    expect(decryptSecret(enc, key)).toBe(secret);
  });

  it('produces a different ciphertext each time (random IV)', () => {
    expect(encryptSecret('same', key)).not.toBe(encryptSecret('same', key));
  });

  it('fails to decrypt with the wrong key', () => {
    const enc = encryptSecret('secret', key);
    expect(() => decryptSecret(enc, randomBytes(32))).toThrow();
  });

  it('detects tampering (GCM auth tag)', () => {
    const enc = encryptSecret('secret', key);
    const parts = enc.split('.');
    const tampered = [parts[0], parts[1], Buffer.from('tampered').toString('base64')].join('.');
    expect(() => decryptSecret(tampered, key)).toThrow();
  });
});

describe('session tokens', () => {
  it('are random, and only the hash is comparable', () => {
    const a = newSessionToken();
    const b = newSessionToken();
    expect(a.token).not.toBe(b.token);
    expect(a.tokenHash).toBe(sha256(a.token));
    expect(a.tokenHash).not.toBe(a.token);
  });
});

describe('rate limiter', () => {
  it('allows up to the limit then throws 429', () => {
    const limiter = new RateLimiter(3, 60_000);
    limiter.check('k');
    limiter.check('k');
    limiter.check('k');
    expect(() => limiter.check('k')).toThrow(HttpError);
    try { limiter.check('k'); } catch (e) { expect((e as HttpError).status).toBe(429); }
  });

  it('tracks keys independently', () => {
    const limiter = new RateLimiter(1, 60_000);
    limiter.check('a');
    expect(() => limiter.check('a')).toThrow();
    expect(() => limiter.check('b')).not.toThrow();
  });
});

describe('input validation', () => {
  it('enforces string bounds', () => {
    expect(str('hello', 'f')).toBe('hello');
    expect(str('  padded  ', 'f')).toBe('padded');
    expect(() => str('', 'f')).toThrow(HttpError);
    expect(() => str('x'.repeat(600), 'f')).toThrow(HttpError);
    expect(() => str(123, 'f')).toThrow(HttpError);
  });

  it('enforces password and email rules', () => {
    expect(() => password('short')).toThrow();
    expect(password('longenough123')).toBe('longenough123');
    expect(email('User@Example.COM')).toBe('user@example.com');
    expect(() => email('bad')).toThrow();
  });

  it('enforces numeric and enum bounds', () => {
    expect(num(0.5, 't', { min: 0, max: 2 })).toBe(0.5);
    expect(() => num(3, 't', { min: 0, max: 2 })).toThrow();
    expect(() => num('1', 't', { min: 0, max: 2 })).toThrow();
    expect(oneOf('dark', 'theme', ['dark', 'light'])).toBe('dark');
    expect(() => oneOf('rainbow', 'theme', ['dark', 'light'])).toThrow();
    expect(bool(true, 'b')).toBe(true);
    expect(() => bool('true', 'b')).toThrow();
  });

  it('rejects oversized and malformed JSON bodies', async () => {
    const big = Readable.from([Buffer.alloc(300 * 1024, 'a')]);
    Object.assign(big, { headers: {} });
    await expect(readJson(big as never)).rejects.toThrow(/too large/);

    const bad = Readable.from([Buffer.from('{not json')]);
    await expect(readJson(bad as never)).rejects.toThrow(/valid JSON/);
  });
});
