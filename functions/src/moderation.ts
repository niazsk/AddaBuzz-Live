/**
 * Server-side multilingual profanity detector (Cloud Functions copy).
 * Kept dependency-free so it can run inside triggers.
 */

const LEET: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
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

const ROMANIZED = [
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

const BANGLA = [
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
];

function normalize(text: string): string {
  let out = '';
  for (const ch of text.toLowerCase()) out += LEET[ch] ?? ch;
  return out.replace(/(.)\1{2,}/g, '$1');
}

export function detectProfanity(text: string): { flagged: boolean; matches: string[] } {
  const normalized = normalize(String(text ?? ''));
  if (!normalized.trim()) return { flagged: false, matches: [] };

  const matches = new Set<string>();
  for (const word of BANGLA) {
    if (normalized.includes(normalize(word))) matches.add(word);
  }
  const tokens = normalized.split(/[^a-z0-9\u0980-\u09ff]+/).filter(Boolean);
  for (const word of [...ENGLISH, ...ROMANIZED]) {
    const target = normalize(word);
    if (tokens.some((t) => t === target || (target.length >= 5 && t.includes(target)))) {
      matches.add(word);
    }
  }
  return { flagged: matches.size > 0, matches: [...matches] };
}
