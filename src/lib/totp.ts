import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import QRCode from 'qrcode';

export const ADMIN_OWNER_EMAIL = (
  process.env.ADMIN_OWNER_EMAIL?.trim() || 'getsupport@nearmatch.in'
).toLowerCase();

export const SESSION_COOKIE_NAME = 'nm_admin_session';
const SESSION_TTL_SEC = 12 * 60 * 60; // 12 hours
const TOTP_STEP_SEC = 30;
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const VAULT_PATH = path.join(process.cwd(), '.totp-vault.json');

type VaultState = {
  secretBase32: string;
  sessionSigningKey: string;
  enrolled: boolean;
  enrolledAt: string | null;
  lastUsedStep: number | null;
};

// In-memory brute-force throttle (max 5 failed attempts per 5 minutes)
const failedAttempts: number[] = [];
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 5 * 60 * 1000;

function toBase32(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function fromBase32(str: string): Buffer {
  const clean = str.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

function loadOrInitVault(): VaultState {
  // Cloud/production override via server env var locks enrollment automatically.
  const envSecret = process.env.ADMIN_TOTP_SECRET?.trim();
  const envSignKey = process.env.ADMIN_SESSION_SECRET?.trim();
  if (envSecret && envSignKey) {
    return {
      secretBase32: envSecret,
      sessionSigningKey: envSignKey,
      enrolled: true,
      enrolledAt: 'env-configured',
      lastUsedStep: null,
    };
  }

  try {
    if (fs.existsSync(VAULT_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(VAULT_PATH, 'utf8')) as VaultState;
      if (parsed.secretBase32 && parsed.sessionSigningKey) {
        return parsed;
      }
    }
  } catch {
    // Re-initialize below if unreadable.
  }

  const fresh: VaultState = {
    secretBase32: toBase32(crypto.randomBytes(20)),
    sessionSigningKey: crypto.randomBytes(32).toString('hex'),
    enrolled: false,
    enrolledAt: null,
    lastUsedStep: null,
  };
  saveVault(fresh);
  return fresh;
}

function saveVault(vault: VaultState): void {
  if (process.env.ADMIN_TOTP_SECRET?.trim()) {
    return;
  }
  try {
    fs.writeFileSync(VAULT_PATH, JSON.stringify(vault, null, 2), { mode: 0o600 });
  } catch {
    // Serverless environments (e.g. Vercel) have a read-only deployment filesystem;
    // persist via ADMIN_TOTP_SECRET + ADMIN_SESSION_SECRET env vars in production.
  }
}

function generateTotpForStep(secretBase32: string, step: number): string {
  const key = fromBase32(secretBase32);
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step), 0);

  const hmac = crypto.createHmac('sha1', key).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  return String(binary % 1_000_000).padStart(6, '0');
}

function timingSafeCodeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

export async function getTotpSetupState(): Promise<{
  enrolled: boolean;
  ownerEmail: string;
  qrDataUrl?: string;
}> {
  const vault = loadOrInitVault();
  if (vault.enrolled) {
    // Permanent security rule: NEVER emit the QR code once enrolled.
    return { enrolled: true, ownerEmail: ADMIN_OWNER_EMAIL };
  }

  const issuer = encodeURIComponent('NearMatch Admin');
  const label = encodeURIComponent(`NearMatch Admin:${ADMIN_OWNER_EMAIL}`);
  const otpauthUri = `otpauth://totp/${label}?secret=${vault.secretBase32}&issuer=${issuer}&algorithm=SHA1&digits=6&period=${TOTP_STEP_SEC}`;

  const qrDataUrl = await QRCode.toDataURL(otpauthUri, {
    width: 240,
    margin: 2,
    color: { dark: '#111114', light: '#FFFFFF' },
  });

  return {
    enrolled: false,
    ownerEmail: ADMIN_OWNER_EMAIL,
    qrDataUrl,
  };
}

export function verifyTotpAndCreateSessionToken(
  emailInput: string,
  codeInput: string,
): { ok: true; token: string; newlyEnrolled: boolean } | { ok: false; error: string } {
  const nowMs = Date.now();
  while (failedAttempts.length > 0 && nowMs - failedAttempts[0] > WINDOW_MS) {
    failedAttempts.shift();
  }
  if (failedAttempts.length >= MAX_ATTEMPTS) {
    return {
      ok: false,
      error: 'Too many failed codes. Wait 5 minutes before trying again.',
    };
  }

  const email = emailInput.trim().toLowerCase();
  if (email !== ADMIN_OWNER_EMAIL) {
    failedAttempts.push(nowMs);
    return { ok: false, error: `Access is restricted strictly to ${ADMIN_OWNER_EMAIL}.` };
  }

  const code = codeInput.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(code)) {
    return { ok: false, error: 'Enter the 6-digit code from your authenticator app.' };
  }

  const vault = loadOrInitVault();
  const currentStep = Math.floor(nowMs / 1000 / TOTP_STEP_SEC);

  let matchedStep: number | null = null;
  for (const offset of [-1, 0, 1]) {
    const candidateStep = currentStep + offset;
    const expected = generateTotpForStep(vault.secretBase32, candidateStep);
    if (timingSafeCodeEquals(code, expected)) {
      matchedStep = candidateStep;
      break;
    }
  }

  if (matchedStep === null) {
    failedAttempts.push(nowMs);
    return {
      ok: false,
      error: 'Invalid or expired 6-digit code. Wait for the next code and try again.',
    };
  }

  // Prevent replaying the exact same 30-second token twice.
  if (vault.lastUsedStep !== null && matchedStep <= vault.lastUsedStep) {
    return {
      ok: false,
      error: 'That 30-second code was already used. Enter the next rotating code.',
    };
  }

  const newlyEnrolled = !vault.enrolled;
  vault.enrolled = true;
  if (!vault.enrolledAt) {
    vault.enrolledAt = new Date().toISOString();
  }
  vault.lastUsedStep = matchedStep;
  saveVault(vault);

  const exp = Math.floor(nowMs / 1000) + SESSION_TTL_SEC;
  const payload = Buffer.from(
    JSON.stringify({ email: ADMIN_OWNER_EMAIL, exp, auth: 'totp' }),
    'utf8',
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', vault.sessionSigningKey)
    .update(payload)
    .digest('base64url');

  return { ok: true, token: `${payload}.${sig}`, newlyEnrolled };
}

export function verifySessionToken(
  token: string | undefined,
): { valid: true; email: string } | { valid: false } {
  if (!token) return { valid: false };
  const parts = token.split('.');
  if (parts.length !== 2) return { valid: false };
  const [payload, sig] = parts;

  const vault = loadOrInitVault();
  const expectedSig = crypto
    .createHmac('sha256', vault.sessionSigningKey)
    .update(payload)
    .digest('base64url');

  if (!timingSafeCodeEquals(sig, expectedSig)) {
    return { valid: false };
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      email?: string;
      exp?: number;
    };
    if (
      parsed.email?.toLowerCase() !== ADMIN_OWNER_EMAIL ||
      !parsed.exp ||
      parsed.exp < Math.floor(Date.now() / 1000)
    ) {
      return { valid: false };
    }
    return { valid: true, email: parsed.email.toLowerCase() };
  } catch {
    return { valid: false };
  }
}
