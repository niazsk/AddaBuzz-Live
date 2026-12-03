export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const rawBase =
    typeof import.meta !== 'undefined' &&
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env
      ?.VITE_API_BASE_URL;
  const base = rawBase?.trim().replace(/\/+$/, '');
  return base ? `${base}${normalizedPath}` : normalizedPath;
}
