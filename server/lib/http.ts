/** Small typed HTTP helpers: JSON responses, cookies, validation and errors. */
import type { IncomingMessage, ServerResponse } from 'node:http';

export class HttpError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, message: string, code = 'error', details?: unknown) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message: string, details?: unknown) =>
  new HttpError(400, message, 'bad_request', details);
export const unauthorized = (message = 'Authentication required') =>
  new HttpError(401, message, 'unauthorized');
export const forbidden = (message = 'Not permitted') => new HttpError(403, message, 'forbidden');
export const notFound = (message = 'Not found') => new HttpError(404, message, 'not_found');
export const conflict = (message: string) => new HttpError(409, message, 'conflict');
export const upstreamFailure = (message: string, code = 'upstream_error', details?: unknown) =>
  new HttpError(502, message, code, details);

export function setSecurityHeaders(res: ServerResponse): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
}

export function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(payload);
}

export function sendError(res: ServerResponse, err: unknown): void {
  if (err instanceof HttpError) {
    sendJson(res, err.status, {
      error: { code: err.code, message: err.message, ...(err.details ? { details: err.details } : {}) }
    });
    return;
  }
  // Unexpected failures are logged server-side but never leak internals to clients.
  console.error('[server] unhandled error:', (err as Error)?.message);
  sendJson(res, 500, { error: { code: 'internal_error', message: 'Unexpected server error' } });
}

const MAX_BODY_BYTES = 256 * 1024;

export async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) throw new HttpError(413, 'Request body too large', 'payload_too_large');
    chunks.push(chunk as Buffer);
  }
  if (size === 0) return {};
  const text = Buffer.concat(chunks).toString('utf8');
  try {
    return JSON.parse(text);
  } catch {
    throw badRequest('Request body must be valid JSON');
  }
}

export function parseCookies(req: IncomingMessage): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const out: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

export function serializeCookie(
  name: string,
  value: string,
  opts: { maxAgeSeconds?: number; secure?: boolean; path?: string } = {}
): string {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${opts.path ?? '/'}`, 'HttpOnly', 'SameSite=Lax'];
  if (opts.maxAgeSeconds !== undefined) parts.push(`Max-Age=${opts.maxAgeSeconds}`);
  if (opts.secure) parts.push('Secure');
  return parts.join('; ');
}

/* ---- Validation helpers: every untrusted value goes through these ---- */

export function str(value: unknown, field: string, { min = 1, max = 500 } = {}): string {
  if (typeof value !== 'string') throw badRequest(`${field} must be a string`, { field });
  const trimmed = value.trim();
  if (trimmed.length < min) throw badRequest(`${field} must be at least ${min} characters`, { field });
  if (trimmed.length > max) throw badRequest(`${field} must be at most ${max} characters`, { field });
  return trimmed;
}

export function optionalStr(value: unknown, field: string, opts?: { max?: number }): string {
  if (value === undefined || value === null || value === '') return '';
  return str(value, field, { min: 0, ...opts });
}

export function email(value: unknown): string {
  const raw = str(value, 'email', { max: 254 }).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(raw)) throw badRequest('email must be a valid address', { field: 'email' });
  return raw;
}

export function password(value: unknown): string {
  if (typeof value !== 'string') throw badRequest('password must be a string', { field: 'password' });
  if (value.length < 10) throw badRequest('password must be at least 10 characters', { field: 'password' });
  if (value.length > 200) throw badRequest('password must be at most 200 characters', { field: 'password' });
  return value;
}

export function num(value: unknown, field: string, { min, max }: { min: number; max: number }): number {
  if (typeof value !== 'number' || Number.isNaN(value)) throw badRequest(`${field} must be a number`, { field });
  if (value < min || value > max) throw badRequest(`${field} must be between ${min} and ${max}`, { field });
  return value;
}

export function bool(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') throw badRequest(`${field} must be a boolean`, { field });
  return value;
}

export function oneOf<T extends string>(value: unknown, field: string, allowed: readonly T[]): T {
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    throw badRequest(`${field} must be one of: ${allowed.join(', ')}`, { field });
  }
  return value as T;
}
