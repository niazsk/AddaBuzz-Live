type ViteEnv = Record<string, string | undefined>;

function readEnv(): ViteEnv | undefined {
  return typeof import.meta !== 'undefined'
    ? (import.meta as unknown as { env?: ViteEnv }).env
    : undefined;
}

function normalizeBase(raw?: string): string {
  return raw?.trim().replace(/\/+$/, '') ?? '';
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
 * game engines whose timers keep running between requests. Falls back to the
 * standard base when no separate live URL is configured.
 */
export function liveApiUrl(path: string): string {
  const env = readEnv();
  const base =
    normalizeBase(env?.VITE_LIVE_API_BASE_URL) || normalizeBase(env?.VITE_API_BASE_URL);
  return withBase(base, path);
}
