import { auth } from './firebase';
import { liveApiUrl } from './apiBase';
import type { UserProfile } from '../types/app';

/**
 * Client wrapper for the Supabase-backed user directory.
 *
 * Reads are server-mediated: the Express API verifies the Firebase ID
 * token and queries Supabase with the service_role key. If the API (or
 * the Supabase table) is not available yet, callers fall back to
 * Firestore so the app keeps working exactly as before.
 */

export interface UserCapacity {
  limit: number;
  count: number;
  remaining: number;
  full: boolean;
  ready: boolean;
}

export interface UserSearchPage {
  users: UserProfile[];
  page: number;
  pageSize: number;
  hasMore: boolean;
}

export class UserDirectoryUnavailableError extends Error {
  constructor(message = 'User directory is not available yet.') {
    super(message);
    this.name = 'UserDirectoryUnavailableError';
  }
}

export class UserCapacityReachedError extends Error {
  constructor(message = 'AddaBuzz is full right now. Please try again later.') {
    super(message);
    this.name = 'UserCapacityReachedError';
  }
}

/** The directory API rejected the caller's Firebase credentials. */
export class UserDirectoryAuthError extends Error {
  constructor(
    message = 'Your sign-in could not be verified for the user directory. Please sign in again.'
  ) {
    super(message);
    this.name = 'UserDirectoryAuthError';
  }
}

async function authToken(): Promise<string | null> {
  const user = auth.currentUser;
  if (!user) return null;
  try {
    return await user.getIdToken();
  } catch {
    return null;
  }
}

async function requestJson<T>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const token = await authToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    // The user directory is served by the always-on Render API; the Vercel
    // deployment does not expose /api/users/* (404).
    res = await fetch(liveApiUrl(path), { ...init, headers });
  } catch {
    throw new UserDirectoryUnavailableError('User directory is unreachable.');
  }

  if (res.status === 503 || res.status === 404) {
    throw new UserDirectoryUnavailableError();
  }
  if (res.status === 401 || res.status === 403) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new UserDirectoryAuthError(body.error || undefined);
  }
  if (res.status === 409) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new UserCapacityReachedError(body.error || undefined);
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || `User directory request failed (${res.status}).`);
  }
  return (await res.json()) as T;
}

function parseProfile(raw: Record<string, unknown>): UserProfile {
  const num = (value: unknown) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  };
  const str = (value: unknown, fallback = '') =>
    typeof value === 'string' ? value : fallback;
  const arr = (value: unknown) =>
    Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];

  return {
    uid: str(raw.uid),
    platformId: str(raw.platformId),
    username: str(raw.username),
    displayName: str(raw.displayName) || str(raw.username),
    bio: str(raw.bio),
    country: str(raw.country),
    gender: (str(raw.gender) || 'Prefer not to say') as UserProfile['gender'],
    accountType: (str(raw.accountType) || 'USER') as UserProfile['accountType'],
    avatarColor: str(raw.avatarColor) || '#6366F1',
    coverGradient: str(raw.coverGradient),
    avatarUrl: str(raw.avatarUrl) || undefined,
    coverUrl: str(raw.coverUrl) || undefined,
    followersCount: num(raw.followersCount),
    followingCount: num(raw.followingCount),
    visitorsCount: num(raw.visitorsCount),
    isOnline: raw.isOnline === true,
    showPresence: raw.showPresence !== false,
    lastActiveLabel: str(raw.lastActiveLabel) || 'Active',
    isNewCreator: raw.isNewCreator === true,
    isSuspended: raw.isSuspended === true,
    isHost: raw.isHost === true,
    superAgentUid: str(raw.superAgentUid) || undefined,
    hostAgencyUid: str(raw.hostAgencyUid) || undefined,
    frameId: str(raw.frameId) || undefined,
    nameFrameId: str(raw.nameFrameId) || undefined,
    ownedFrameIds: arr(raw.ownedFrameIds),
    ownedNameFrameIds: arr(raw.ownedNameFrameIds),
  };
}

export async function fetchUserCapacity(): Promise<UserCapacity> {
  const data = await requestJson<{
    limit?: number;
    count?: number;
    remaining?: number;
    full?: boolean;
    ready?: boolean;
  }>('/api/users/capacity');
  const limit = Number(data.limit ?? 3000);
  const count = Number(data.count ?? 0);
  return {
    limit,
    count,
    remaining: Number(data.remaining ?? Math.max(0, limit - count)),
    full: Boolean(data.full),
    ready: Boolean(data.ready),
  };
}

/**
 * Resolves one profile by platform ID or username. Returns null when the
 * user genuinely does not exist; throws when the directory is offline so
 * the caller can fall back to Firestore.
 */
export async function lookupUserByQuery(query: string): Promise<UserProfile | null> {
  const q = query.trim();
  if (!q) return null;
  const data = await requestJson<{ user?: Record<string, unknown> | null }>(
    `/api/users/lookup?q=${encodeURIComponent(q)}`
  );
  if (!data.user) return null;
  const profile = parseProfile(data.user);
  return profile.uid ? profile : null;
}

export async function searchUsers(
  query: string,
  page = 0,
  pageSize = 20
): Promise<UserSearchPage> {
  const q = query.trim();
  const data = await requestJson<{
    users?: Record<string, unknown>[];
    page?: number;
    pageSize?: number;
    hasMore?: boolean;
  }>(
    `/api/users/search?q=${encodeURIComponent(q)}&page=${page}&pageSize=${pageSize}`
  );
  return {
    users: (data.users ?? []).map(parseProfile).filter((u) => Boolean(u.uid)),
    page: Number(data.page ?? page),
    pageSize: Number(data.pageSize ?? pageSize),
    hasMore: Boolean(data.hasMore),
  };
}

/**
 * Mirrors the signed-in user's Firestore profile into the Supabase
 * directory. `uid` may only differ from the caller for admins.
 *
 * Repeated calls are collapsed: profile writes often fire several mirrors
 * in a row, and each one costs Firestore reads + Supabase egress. One sync
 * per user per 15s (plus in-flight de-duplication) is plenty.
 */
const SYNC_COOLDOWN_MS = 15_000;
const lastSyncAt = new Map<string, number>();
const inFlightSync = new Map<string, Promise<void>>();

export async function syncUserDirectory(uid?: string): Promise<void> {
  const key = uid ?? 'self';
  const pending = inFlightSync.get(key);
  if (pending) return pending;
  const last = lastSyncAt.get(key);
  if (last !== undefined && Date.now() - last < SYNC_COOLDOWN_MS) return;

  lastSyncAt.set(key, Date.now());
  const run = requestJson<{ ok?: boolean }>('/api/users/sync', {
    method: 'POST',
    body: JSON.stringify(uid ? { uid } : {}),
  })
    .then(() => undefined)
    .finally(() => inFlightSync.delete(key));
  inFlightSync.set(key, run);
  return run;
}

export function isUserDirectoryIssue(err: unknown): boolean {
  return err instanceof UserDirectoryUnavailableError;
}

/** Removes a deleted user from the Supabase read model (admin or self). */
export async function deleteUserDirectoryEntry(uid: string): Promise<void> {
  await requestJson<{ ok?: boolean; deleted?: boolean }>('/api/users/delete', {
    method: 'POST',
    body: JSON.stringify({ uid }),
  });
}
