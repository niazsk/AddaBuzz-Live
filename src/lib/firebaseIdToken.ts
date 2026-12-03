import crypto from 'node:crypto';

export const GOOGLE_SECURE_TOKEN_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

export interface VerifiedFirebaseUser {
  uid: string;
  email?: string;
}

interface CertCache {
  certs: Record<string, string>;
  expiresAtMs: number;
}

let certCache: CertCache | null = null;

function base64UrlDecode(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padLen), 'base64');
}

function parseMaxAgeSeconds(cacheControl: string | null): number {
  if (!cacheControl) return 3600;
  const match = /max-age=(\d+)/i.exec(cacheControl);
  if (!match) return 3600;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 3600;
}

export async function fetchGooglePublicCerts(
  fetchImpl: typeof fetch = fetch,
  nowMs: number = Date.now()
): Promise<Record<string, string>> {
  if (certCache && nowMs < certCache.expiresAtMs) {
    return certCache.certs;
  }
  const res = await fetchImpl(GOOGLE_SECURE_TOKEN_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase public keys (${res.status}).`);
  }
  const certs = (await res.json()) as Record<string, string>;
  const maxAgeSec = parseMaxAgeSeconds(res.headers.get('cache-control'));
  certCache = {
    certs,
    expiresAtMs: nowMs + maxAgeSec * 1000,
  };
  return certs;
}

export function clearCertCacheForTest(): void {
  certCache = null;
}

export async function verifyFirebaseIdToken(
  token: string,
  options: {
    projectId: string;
    nowSeconds?: number;
    certs?: Record<string, string>;
    fetchImpl?: typeof fetch;
  }
): Promise<VerifiedFirebaseUser> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Firebase ID token.');
  }
  const [headerB64, payloadB64, sigB64] = parts;

  let header: { alg?: unknown; kid?: unknown };
  let payload: Record<string, unknown>;
  try {
    header = JSON.parse(base64UrlDecode(headerB64).toString('utf8')) as {
      alg?: unknown;
      kid?: unknown;
    };
    payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8')) as Record<
      string,
      unknown
    >;
  } catch {
    throw new Error('Invalid Firebase ID token encoding.');
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    throw new Error('Unsupported Firebase ID token header.');
  }

  const nowSec = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  const exp = Number(payload.exp ?? 0);
  const iat = Number(payload.iat ?? 0);
  const expectedIssuer = `https://securetoken.google.com/${options.projectId}`;

  if (!Number.isFinite(exp) || exp <= nowSec) {
    throw new Error('Firebase ID token has expired.');
  }
  if (!Number.isFinite(iat) || iat > nowSec + 60) {
    throw new Error('Firebase ID token issued-at time is invalid.');
  }
  if (payload.aud !== options.projectId) {
    throw new Error('Firebase ID token audience mismatch.');
  }
  if (payload.iss !== expectedIssuer) {
    throw new Error('Firebase ID token issuer mismatch.');
  }
  if (typeof payload.sub !== 'string' || payload.sub.trim().length === 0 || payload.sub.length > 128) {
    throw new Error('Firebase ID token subject is invalid.');
  }

  const certs =
    options.certs ?? (await fetchGooglePublicCerts(options.fetchImpl, nowSec * 1000));
  const pem = certs[header.kid];
  if (!pem) {
    throw new Error('Firebase ID token key ID not found.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signatureValid = verifier.verify(pem, base64UrlDecode(sigB64));
  if (!signatureValid) {
    throw new Error('Firebase ID token signature verification failed.');
  }

  return {
    uid: payload.sub,
    ...(typeof payload.email === 'string' ? { email: payload.email } : {}),
  };
}

export function extractBearerToken(authHeader: string | string[] | undefined): string | null {
  const raw = Array.isArray(authHeader) ? authHeader[0] : authHeader;
  if (typeof raw !== 'string') return null;
  const match = /^Bearer\s+(.+)$/i.exec(raw.trim());
  return match?.[1]?.trim() || null;
}
