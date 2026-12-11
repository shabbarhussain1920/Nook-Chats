const ADJECTIVES = [
  'Sunny',
  'Mellow',
  'Briar',
  'Cozy',
  'Kind',
  'Velvet',
  'Brisk',
  'Maple',
  'Amber',
  'Quiet',
  'Lively',
  'Pebble',
  'Cedar',
  'Golden',
  'Gentle',
  'Clover',
  'Linen',
  'River',
];

const NOUNS = [
  'Otter',
  'Finch',
  'Sparrow',
  'Badger',
  'Fox',
  'Heron',
  'Wren',
  'Panda',
  'Hare',
  'Robin',
  'Koala',
  'Puffin',
  'Lark',
  'Seal',
  'Quail',
  'Lynx',
  'Owl',
  'Bumble',
];

export function generateRandomGuestName(): string {
  const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const noun = NOUNS[Math.floor(Math.random() * NOUNS.length)];
  const candidate = `${adj}${noun}`;
  return candidate.slice(0, 24);
}

export function getInitials(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return 'NK';
  const parts = cleaned.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  const caps = cleaned.match(/[A-Z]/g);
  if (caps && caps.length >= 2) {
    return `${caps[0]}${caps[1]}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

export function sanitizeGuestName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, 24);
}

export function sanitizeNookId(raw: string): string {
  return raw
    .trim()
    .replace(/^@+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 20);
}

export function isValidNookId(id: string): boolean {
  return /^[a-z0-9_]{3,20}$/.test(id);
}

export function suggestNookId(name: string, email?: string | null): string {
  const fromName = sanitizeNookId(name.replace(/\s+/g, '_'));
  if (fromName.length >= 3) return fromName;
  const emailPrefix = email ? sanitizeNookId(email.split('@')[0] || '') : '';
  if (emailPrefix.length >= 3) return emailPrefix;
  const base = fromName || emailPrefix || 'nook';
  return `${base}_${Math.floor(100 + Math.random() * 900)}`.slice(0, 20);
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const hashBuf = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic 64-hex fallback if crypto.subtle is unavailable
  let h1 = 0x811c9dc5;
  let h2 = 0x1000193;
  for (let i = 0; i < bytes.length; i++) {
    h1 ^= bytes[i];
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= bytes[i] + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const hex = `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
  return hex.repeat(4).slice(0, 64);
}

export async function hashUsernameKey(name: string): Promise<string> {
  const normalized = sanitizeGuestName(name).toLowerCase();
  return sha256Hex(`nook:username:${normalized}`);
}

export async function hashEmailKey(email: string): Promise<string> {
  const normalized = email.trim().toLowerCase();
  return sha256Hex(`nook:email:${normalized}`);
}

export function generateGuestSessionToken(): string {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    const hex = Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return `gs_${hex}`;
  }
  const fallbackHex = Array.from({ length: 32 }, () =>
    Math.floor(Math.random() * 16).toString(16)
  ).join('');
  return `gs_${fallbackHex}`;
}

export function isValidGuestSessionToken(token: string | undefined | null): token is string {
  return typeof token === 'string' && /^gs_[a-f0-9]{32}$/.test(token);
}

export function formatRemainingTime(targetMs: number, nowMs: number = Date.now()): string {
  const diff = Math.max(0, targetMs - nowMs);
  const totalSec = Math.floor(diff / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, '0')}m`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
