export interface IceServerEntry {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export interface ResolvedIceServers {
  iceServers: IceServerEntry[];
  provider: 'turnix' | 'static-turn' | 'stun-only';
  expiresAt?: string;
}

export const TURNIX_ICE_ENDPOINT = 'https://turnix.io/api/v1/credentials/ice';
export const DEFAULT_TURNIX_TTL_SECONDS = 3600;

export const DEFAULT_STUN_SERVERS: IceServerEntry[] = [
  {
    urls: [
      'stun:stun.l.google.com:19302',
      'stun:stun1.l.google.com:19302',
    ],
  },
];

export function extractClientIp(
  headers: Record<string, string | string[] | undefined>,
  remoteAddress?: string | null
): string | undefined {
  const forwarded = headers['x-forwarded-for'];
  const rawForwarded = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  if (typeof rawForwarded === 'string' && rawForwarded.trim()) {
    const first = rawForwarded.split(',')[0]?.trim();
    if (first && !isLoopbackIp(first)) return first;
  }

  const realIp = headers['x-real-ip'];
  const rawReal = Array.isArray(realIp) ? realIp[0] : realIp;
  if (typeof rawReal === 'string' && rawReal.trim() && !isLoopbackIp(rawReal.trim())) {
    return rawReal.trim();
  }

  if (typeof remoteAddress === 'string' && remoteAddress.trim()) {
    const cleaned = remoteAddress.replace(/^::ffff:/, '').trim();
    if (cleaned && !isLoopbackIp(cleaned)) return cleaned;
  }

  return undefined;
}

function isLoopbackIp(ip: string): boolean {
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
}

export function buildStaticIceServers(params: {
  turnUrl?: string;
  turnUsername?: string;
  turnCredential?: string;
}): IceServerEntry[] {
  const iceServers: IceServerEntry[] = [...DEFAULT_STUN_SERVERS];
  const turnUrl = params.turnUrl?.trim();
  const turnUsername = params.turnUsername?.trim();
  const turnCredential = params.turnCredential?.trim();

  if (turnUrl && turnUsername && turnCredential) {
    iceServers.push({
      urls: [
        `turn:${turnUrl}`,
        `turn:${turnUrl}?transport=tcp`,
        `turns:${turnUrl}`,
      ],
      username: turnUsername,
      credential: turnCredential,
    });
  }

  return iceServers;
}

export async function fetchTurnixIceServers(params: {
  apiToken: string;
  clientIp?: string;
  roomId?: string;
  ttlSeconds?: number;
  fetchImpl?: typeof fetch;
}): Promise<ResolvedIceServers> {
  const fetchFn = params.fetchImpl ?? fetch;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${params.apiToken}`,
    'Content-Type': 'application/json',
  };
  if (params.clientIp) {
    headers['X-TURN-CLIENT-IP'] = params.clientIp;
  }

  const body: Record<string, unknown> = {
    ttl: params.ttlSeconds ?? DEFAULT_TURNIX_TTL_SECONDS,
  };
  if (params.roomId && /^[a-zA-Z0-9_-]{3,128}$/.test(params.roomId)) {
    body.room = params.roomId;
  }

  const res = await fetchFn(TURNIX_ICE_ENDPOINT, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Turnix ICE request failed (${res.status}): ${text.slice(0, 200)}`);
  }

  const data = (await res.json()) as {
    iceServers?: IceServerEntry[];
    expiresAt?: string;
  };

  if (!Array.isArray(data.iceServers) || data.iceServers.length === 0) {
    throw new Error('Turnix ICE response did not contain any iceServers.');
  }

  return {
    iceServers: data.iceServers,
    provider: 'turnix',
    ...(data.expiresAt ? { expiresAt: data.expiresAt } : {}),
  };
}

export async function resolveIceServers(params: {
  turnixApiToken?: string;
  turnUrl?: string;
  turnUsername?: string;
  turnCredential?: string;
  clientIp?: string;
  roomId?: string;
  fetchImpl?: typeof fetch;
  onTurnixError?: (err: unknown) => void;
}): Promise<ResolvedIceServers> {
  const token = params.turnixApiToken?.trim();
  if (token) {
    try {
      return await fetchTurnixIceServers({
        apiToken: token,
        clientIp: params.clientIp,
        roomId: params.roomId,
        fetchImpl: params.fetchImpl,
      });
    } catch (err) {
      params.onTurnixError?.(err);
    }
  }

  const hasStaticTurn = Boolean(
    params.turnUrl?.trim() &&
      params.turnUsername?.trim() &&
      params.turnCredential?.trim()
  );

  return {
    iceServers: buildStaticIceServers({
      turnUrl: params.turnUrl,
      turnUsername: params.turnUsername,
      turnCredential: params.turnCredential,
    }),
    provider: hasStaticTurn ? 'static-turn' : 'stun-only',
  };
}
