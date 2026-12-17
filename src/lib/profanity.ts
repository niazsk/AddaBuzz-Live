/**
 * Multilingual profanity / abuse detector.
 *
 * Handles English, Bangla script and romanized Bangla (including common
 * leetspeak substitutions and repeated letters). It is intentionally
 * conservative: short English words must match a whole token, so innocent
 * words like "class" or "assassin" are not flagged.
 */

const LEET: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
  $: 's',
  '!': 'i',
};

const ENGLISH = [
  'fuck',
  'motherfucker',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'cunt',
  'dick',
  'pussy',
  'slut',
  'whore',
  'rape',
  'retard',
];

const ROMANIZED_BN = [
  'madarchod',
  'bhenchod',
  'banchod',
  'bhosdike',
  'khanki',
  'chud',
  'chod',
  'gandu',
  'harami',
  'kutta',
  'suar',
  'randi',
  'magi',
];

const BANGLA_SCRIPT = [
  'চোদ',
  'মাদারচোদ',
  'ভেনচোদ',
  'খানকি',
  'মাগি',
  'গুদ',
  'গান্ডু',
  'হারামি',
  'কুত্তা',
  'শুয়োর',
  'রান্ড',
  'ভোদা',
  'বাল',
  'ধন',
];

function normalize(text: string): string {
  let out = '';
  for (const ch of text.toLowerCase()) {
    const mapped = LEET[ch] ?? ch;
    out += mapped;
  }
  // Collapse runs of the same character: "fuuuck" -> "fuck".
  out = out.replace(/(.)\1{2,}/g, '$1');
  return out;
}

export interface ProfanityResult {
  flagged: boolean;
  matches: string[];
}

export function detectProfanity(text: string): ProfanityResult {
  const raw = String(text ?? '');
  if (!raw.trim()) return { flagged: false, matches: [] };

  const normalized = normalize(raw);
  const matches = new Set<string>();

  // Bangla script: match anywhere in the text.
  for (const word of BANGLA_SCRIPT) {
    if (normalized.includes(normalize(word))) matches.add(word);
  }

  const tokens = normalized.split(/[^a-z0-9\u0980-\u09ff]+/).filter(Boolean);
  // Merge runs of single letters so "f u c k" is treated as "fuck".
  const merged: string[] = [];
  let buffer = '';
  for (const token of tokens) {
    if (token.length === 1) {
      buffer += token;
      continue;
    }
    if (buffer) {
      merged.push(buffer);
      buffer = '';
    }
    merged.push(token);
  }
  if (buffer) merged.push(buffer);

  for (const word of [...ENGLISH, ...ROMANIZED_BN]) {
    const target = normalize(word);
    for (const token of merged) {
      if (token === target || (target.length >= 5 && token.includes(target))) {
        matches.add(word);
        break;
      }
    }
  }

  return { flagged: matches.size > 0, matches: [...matches] };
}

/** Throws when the text contains abuse. Used by chat/DM send paths. */
export function assertCleanText(text: string): void {
  const result = detectProfanity(text);
  if (result.flagged) {
    throw new Error('Message blocked: abusive language is not allowed.');
  }
}
