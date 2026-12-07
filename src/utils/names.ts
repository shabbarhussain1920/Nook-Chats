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
