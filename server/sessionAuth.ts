import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type express from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SESSION_KEY_FILE = path.resolve(__dirname, '..', '.nifty-session.key');

export const SESSION_COOKIE_NAME = 'myaitrader_session';
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days persistent login cookie

export interface VerifiedSessionUser {
  uid: string;
  email: string;
  displayName: string;
}

interface SignedSessionPayload extends VerifiedSessionUser {
  iat: number;
  exp: number;
}

let cachedSigningKey: Buffer | null = null;

function getSessionSigningKey(): Buffer {
  if (cachedSigningKey) return cachedSigningKey;

  const envSecret = (process.env['SESSION_SECRET'] || '').trim();
  if (envSecret.length >= 16) {
    cachedSigningKey = crypto.createHash('sha256').update(envSecret).digest();
    return cachedSigningKey;
  }

  try {
    if (fs.existsSync(SESSION_KEY_FILE)) {
      const hex = fs.readFileSync(SESSION_KEY_FILE, 'utf8').trim();
      if (/^[0-9a-f]{64}$/i.test(hex)) {
        cachedSigningKey = Buffer.from(hex, 'hex');
        return cachedSigningKey;
      }
    }
    const fresh = crypto.randomBytes(32);
    fs.writeFileSync(SESSION_KEY_FILE, fresh.toString('hex'), { encoding: 'utf8', mode: 0o600 });
    cachedSigningKey = fresh;
    return cachedSigningKey;
  } catch {
    // Fallback ephemeral key if filesystem is strictly read-only
    cachedSigningKey = crypto.randomBytes(32);
    return cachedSigningKey;
  }
}

export function signSessionCookie(user: VerifiedSessionUser): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: SignedSessionPayload = {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName || user.email.split('@')[0] || 'Trader',
    iat: nowSec,
    exp: nowSec + SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSigningKey())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionCookieValue(rawCookie: unknown): VerifiedSessionUser | null {
  if (typeof rawCookie !== 'string' || !rawCookie.includes('.')) return null;
  const parts = rawCookie.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSigningKey())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as Partial<SignedSessionPayload>;
    if (
      typeof parsed.uid !== 'string' ||
      !parsed.uid ||
      typeof parsed.email !== 'string' ||
      !parsed.email ||
      typeof parsed.exp !== 'number' ||
      parsed.exp < Math.floor(Date.now() / 1000)
    ) {
      return null;
    }
    return {
      uid: parsed.uid,
      email: parsed.email,
      displayName: typeof parsed.displayName === 'string' && parsed.displayName ? parsed.displayName : parsed.email,
    };
  } catch {
    return null;
  }
}

export function getSessionCookieOptions(req: express.Request): express.CookieOptions {
  const isHttps =
    req.secure ||
    String(req.headers['x-forwarded-proto'] || '')
      .toLowerCase()
      .includes('https');
  return {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    path: '/',
    maxAge: SESSION_TTL_SECONDS * 1000,
  };
}

export function readSessionFromRequest(req: express.Request): VerifiedSessionUser | null {
  const cookies = (req as express.Request & { cookies?: Record<string, unknown> }).cookies;
  if (!cookies) return null;
  return verifySessionCookieValue(cookies[SESSION_COOKIE_NAME]);
}
