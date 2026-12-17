type ViteEnv = Record<string, unknown>;

function readEnv(): ViteEnv | undefined {
  return typeof import.meta !== 'undefined'
    ? (import.meta as unknown as { env?: ViteEnv }).env
    : undefined;
}

function normalizeBase(raw?: unknown): string {
  return typeof raw === 'string' ? raw.trim().replace(/\/+$/, '') : '';
}

function withBase(base: string, path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return base ? `${base}${normalizedPath}` : normalizedPath;
}

/**
 * Standard REST API base (Vercel): user directory, media tokens, ICE
 * servers and other short-lived request/response routes.
 */
export function apiUrl(path: string): string {
  return withBase(normalizeBase(readEnv()?.VITE_API_BASE_URL), path);
}

/**
 * Live-state API base (Render, always-on): SSE streams, DM realtime and the
 * game engines whose timers keep running between requests.
 *
 * A production build must never silently send these to the serverless host:
 * if VITE_LIVE_API_BASE_URL is missing, the always-on Render service is used.
 * In development it falls back to the standard base (or same-origin).
 */
const DEFAULT_LIVE_API_BASE = 'https://addabuzz-live-620q.onrender.com';

export function liveApiUrl(path: string): string {
  const env = readEnv();
  const configuredLive = normalizeBase(env?.VITE_LIVE_API_BASE_URL);
  const base =
    configuredLive ||
    (env?.PROD ? DEFAULT_LIVE_API_BASE : normalizeBase(env?.VITE_API_BASE_URL));
  return withBase(base, path);
}
