/**
 * Server-only Firestore reader for the Supabase user directory.
 *
 * The client never imports this module: it uses `googleapis` with the
 * Firebase service account to read `users/*` directly. Keeping the read
 * server-side means the Supabase replica is built from trusted data
 * (accountType / isSuspended can never be spoofed by a browser).
 */
import { google } from 'googleapis';
import firebaseConfig from '../../firebase-applet-config.json';

type JsonObject = Record<string, unknown>;

export interface FirestoreUserDoc {
  uid: string;
  data: JsonObject;
  updateTime?: string;
}

export interface SupabaseUserRow {
  uid: string;
  platform_id: string;
  username: string;
  display_name: string;
  bio: string;
  country: string;
  gender: string;
  account_type: string;
  avatar_color: string;
  cover_gradient: string;
  avatar_url: string | null;
  cover_url: string | null;
  followers_count: number;
  following_count: number;
  visitors_count: number;
  is_online: boolean;
  show_presence: boolean;
  last_active_label: string;
  is_new_creator: boolean;
  is_suspended: boolean;
  is_host: boolean;
  super_agent_uid: string | null;
  host_agency_uid: string | null;
  frame_id: string | null;
  name_frame_id: string | null;
  owned_frame_ids: string[];
  owned_name_frame_ids: string[];
  firestore_updated_at: string;
  created_at: string;
  updated_at: string;
  synced_at: string;
}

const ACCOUNT_TYPES = new Set(['USER', 'AGENT', 'SP', 'BD Agent']);
const GENDERS = new Set(['Male', 'Female', 'Prefer not to say']);
const ADMIN_EMAILS = ['niazskapp@gmail.com', 'fayselsk@gmail.com'];

interface FirestoreDocumentsApi {
  get(params: { name: string }): Promise<{ data: unknown }>;
  list(params: {
    parent: string;
    collectionId: string;
    pageSize?: number;
    pageToken?: string;
    showMissing?: boolean;
  }): Promise<{ data: unknown }>;
  runQuery(params: {
    parent: string;
    requestBody: unknown;
  }): Promise<{ data: unknown }>;
  patch(params: {
    name: string;
    updateMask?: { fieldPaths?: string[] };
    requestBody?: unknown;
  }): Promise<{ data: unknown }>;
}

interface Store {
  documents: FirestoreDocumentsApi;
  parent: string;
}

let cachedStore: Store | null | undefined;

function getStore(): Store | null {
  if (cachedStore !== undefined) return cachedStore;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY?.trim();
  if (!raw) {
    cachedStore = null;
    return cachedStore;
  }
  try {
    const credentials = JSON.parse(raw) as JsonObject;
    const projectId =
      process.env.FIREBASE_PROJECT_ID?.trim() ||
      String(credentials.project_id || firebaseConfig.projectId);
    const databaseId =
      process.env.FIRESTORE_DATABASE_ID?.trim() || firebaseConfig.firestoreDatabaseId;
    const auth: unknown = new google.auth.GoogleAuth({
      credentials: credentials as never,
      scopes: ['https://www.googleapis.com/auth/datastore'],
    });
    const firestore = google.firestore({ version: 'v1', auth: auth as never }) as unknown as {
      projects: { databases: { documents: FirestoreDocumentsApi } };
    };
    cachedStore = {
      documents: firestore.projects.databases.documents,
      parent: `projects/${projectId}/databases/${databaseId}/documents`,
    };
  } catch (err) {
    console.error(
      '[users] FIREBASE_SERVICE_ACCOUNT_KEY is not valid JSON:',
      err instanceof Error ? err.message : err
    );
    cachedStore = null;
  }
  return cachedStore;
}

export function isUserDirectoryConfigured(): boolean {
  return getStore() !== null;
}

export function decodeValue(value: unknown): unknown {
  if (!value || typeof value !== 'object') return null;
  const v = value as JsonObject;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('timestampValue' in v) return v.timestampValue;
  if ('nullValue' in v) return null;
  if ('referenceValue' in v) return v.referenceValue;
  if ('arrayValue' in v) {
    const arr = (v.arrayValue as JsonObject)?.values;
    return Array.isArray(arr) ? arr.map(decodeValue) : [];
  }
  if ('mapValue' in v) {
    const fields = (v.mapValue as JsonObject)?.fields as JsonObject | undefined;
    return decodeFields(fields ?? {});
  }
  return null;
}

export function decodeFields(fields: JsonObject): JsonObject {
  const out: JsonObject = {};
  for (const [key, value] of Object.entries(fields || {})) {
    out[key] = decodeValue(value);
  }
  return out;
}

function asString(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value;
  if (value == null) return fallback;
  return String(value);
}

function asNullableString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function asNumber(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : 0;
}

function asBoolean(value: unknown): boolean {
  return value === true;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((v): v is string => typeof v === 'string');
}

function asIso(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : fallback;
}

/** A profile without platform ID / username cannot be looked up. */
export function isSyncableUserDoc(doc: FirestoreUserDoc | null): boolean {
  if (!doc) return false;
  const platformId = asString(doc.data.platformId).trim();
  const username = asString(doc.data.username).trim().toLowerCase();
  return platformId.length > 0 && username.length > 0;
}

export function mapFirestoreUserToRow(doc: FirestoreUserDoc): SupabaseUserRow {
  const d = doc.data;
  const now = new Date().toISOString();
  const username = asString(d.username).trim().toLowerCase();
  const accountType = asString(d.accountType);
  const gender = asString(d.gender);
  return {
    uid: doc.uid,
    platform_id: asString(d.platformId).trim(),
    username,
    display_name: asString(d.displayName).trim() || username,
    bio: asString(d.bio),
    country: asString(d.country),
    gender: GENDERS.has(gender) ? gender : 'Prefer not to say',
    account_type: ACCOUNT_TYPES.has(accountType) ? accountType : 'USER',
    avatar_color: asString(d.avatarColor) || '#6366F1',
    cover_gradient: asString(d.coverGradient),
    avatar_url: asNullableString(d.avatarUrl),
    cover_url: asNullableString(d.coverUrl),
    followers_count: asNumber(d.followersCount),
    following_count: asNumber(d.followingCount),
    visitors_count: asNumber(d.visitorsCount),
    is_online: asBoolean(d.isOnline),
    show_presence: d.showPresence === undefined ? true : asBoolean(d.showPresence),
    last_active_label: asString(d.lastActiveLabel) || 'Active',
    is_new_creator: asBoolean(d.isNewCreator),
    is_suspended: asBoolean(d.isSuspended),
    is_host: asBoolean(d.isHost),
    super_agent_uid: asNullableString(d.superAgentUid),
    host_agency_uid: asNullableString(d.hostAgencyUid),
    frame_id: asNullableString(d.frameId),
    name_frame_id: asNullableString(d.nameFrameId),
    owned_frame_ids: asStringArray(d.ownedFrameIds),
    owned_name_frame_ids: asStringArray(d.ownedNameFrameIds),
    firestore_updated_at: asIso(doc.updateTime ?? d.updatedAt, now),
    created_at: asIso(d.createdAt, now),
    updated_at: asIso(d.updatedAt, now),
    synced_at: now,
  };
}

/** Public shape returned to the app (no email / private fields). */
export function rowToPublicProfile(row: SupabaseUserRow): Record<string, unknown> {
  return {
    uid: row.uid,
    platformId: row.platform_id,
    username: row.username,
    displayName: row.display_name,
    bio: row.bio,
    country: row.country,
    gender: row.gender,
    accountType: row.account_type,
    avatarColor: row.avatar_color,
    coverGradient: row.cover_gradient,
    avatarUrl: row.avatar_url ?? undefined,
    coverUrl: row.cover_url ?? undefined,
    followersCount: row.followers_count,
    followingCount: row.following_count,
    visitorsCount: row.visitors_count,
    isOnline: row.is_online,
    showPresence: row.show_presence,
    lastActiveLabel: row.last_active_label,
    isNewCreator: row.is_new_creator,
    isSuspended: row.is_suspended,
    isHost: row.is_host,
    superAgentUid: row.super_agent_uid ?? undefined,
    hostAgencyUid: row.host_agency_uid ?? undefined,
    frameId: row.frame_id ?? undefined,
    nameFrameId: row.name_frame_id ?? undefined,
    ownedFrameIds: row.owned_frame_ids,
    ownedNameFrameIds: row.owned_name_frame_ids,
  };
}

function docPath(documents: Store['documents'], path: string): string {
  return `${getStore()!.parent}/${path}`;
}

function isNotFound(err: unknown): boolean {
  const e = err as { code?: number; response?: { status?: number }; message?: string };
  return (
    e?.code === 404 ||
    e?.response?.status === 404 ||
    /not found|NOT_FOUND/i.test(e?.message ?? '')
  );
}

async function getDocByPath(path: string): Promise<{ data: JsonObject; updateTime?: string } | null> {
  const store = getStore();
  if (!store) return null;
  try {
    const res = await store.documents.get({ name: docPath(store.documents, path) });
    const fields = (res.data as { fields?: JsonObject })?.fields ?? {};
    return {
      data: decodeFields(fields),
      updateTime: (res.data as { updateTime?: string })?.updateTime,
    };
  } catch (err) {
    if (isNotFound(err)) return null;
    throw err;
  }
}

export async function getFirestoreUser(uid: string): Promise<FirestoreUserDoc | null> {
  if (!uid) return null;
  const doc = await getDocByPath(`users/${uid}`);
  if (!doc) return null;
  return { uid, data: doc.data, updateTime: doc.updateTime };
}

export async function getFirestoreUserPrivateEmail(uid: string): Promise<string | null> {
  const doc = await getDocByPath(`userPrivate/${uid}`);
  return doc ? asNullableString(doc.data.email) : null;
}

/**
 * True when `wallets/{uid}/transactions/{txId}` exists as a DEBIT of exactly
 * `amount` made with `idempotencyKey` - i.e. the wallet really paid for this
 * bet. The debit is written by the client, so game routes use this to verify
 * it before promoting a bet slip.
 */
export async function walletDebitMatches(
  uid: string,
  txId: string,
  amount: number,
  idempotencyKey: string
): Promise<boolean> {
  if (!uid || !txId || !idempotencyKey) return false;
  const doc = await getDocByPath(`wallets/${uid}/transactions/${txId}`);
  if (!doc) return false;
  return (
    String(doc.data.uid ?? '') === uid &&
    String(doc.data.direction ?? '') === 'DEBIT' &&
    String(doc.data.idempotencyKey ?? '') === idempotencyKey &&
    Number(doc.data.amount ?? 0) === amount
  );
}

async function runUserQuery(fieldPath: string, value: string): Promise<FirestoreUserDoc | null> {
  const store = getStore();
  if (!store) return null;
  const res = await store.documents.runQuery({
    parent: store.parent,
    requestBody: {
      structuredQuery: {
        from: [{ collectionId: 'users' }],
        where: {
          fieldFilter: {
            field: { fieldPath },
            op: 'EQUAL',
            value: { stringValue: value },
          },
        },
        limit: 1,
      },
    },
  });
  const items = (res.data ?? []) as Array<{ document?: JsonObject }>;
  const document = items.find((item) => item.document)?.document;
  if (!document) return null;
  const name = String(document.name ?? '');
  const uid = name.slice(name.lastIndexOf('/') + 1);
  const fields = (document.fields as JsonObject | undefined) ?? {};
  return {
    uid,
    data: decodeFields(fields),
    updateTime: (document.updateTime as string | undefined) ?? undefined,
  };
}

export async function findFirestoreUserByPlatformId(
  platformId: string
): Promise<FirestoreUserDoc | null> {
  return runUserQuery('platformId', platformId.trim());
}

export async function findFirestoreUserByUsername(
  username: string
): Promise<FirestoreUserDoc | null> {
  const normalized = username.trim().toLowerCase();
  if (!normalized) return null;
  const store = getStore();
  if (!store) return null;
  const index = await getDocByPath(`usernames/${normalized}`);
  const uid = index ? asString(index.data.uid).trim() : '';
  if (uid) {
    return getFirestoreUser(uid);
  }
  return runUserQuery('username', normalized);
}

export async function listFirestoreUsers(
  pageToken?: string,
  pageSize = 300
): Promise<{ users: FirestoreUserDoc[]; nextPageToken?: string }> {
  const store = getStore();
  if (!store) return { users: [] };
  const res = await store.documents.list({
    parent: store.parent,
    collectionId: 'users',
    pageSize,
    pageToken,
    showMissing: false,
  });
  const docs = ((res.data as { documents?: JsonObject[] }).documents ?? []).map((document) => {
    const name = String(document.name ?? '');
    const fields = (document.fields as JsonObject | undefined) ?? {};
    return {
      uid: name.slice(name.lastIndexOf('/') + 1),
      data: decodeFields(fields),
      updateTime: (document.updateTime as string | undefined) ?? undefined,
    };
  });
  return {
    users: docs,
    nextPageToken: (res.data as { nextPageToken?: string }).nextPageToken,
  };
}

export async function isFirestoreAdmin(uid: string): Promise<boolean> {
  if (!uid) return false;
  const adminDoc = await getDocByPath(`admins/${uid}`);
  if (adminDoc) return true;
  const email = await getFirestoreUserPrivateEmail(uid);
  return Boolean(email && ADMIN_EMAILS.includes(email.toLowerCase()));
}

/**
 * Sets the suspension flag on a user document using the server credentials.
 * Used by backend moderation (abusive language). Rules are bypassed because
 * this is an IAM-authenticated Admin request.
 */
export async function suspendFirestoreUser(uid: string, reason: string): Promise<boolean> {
  const store = getStore();
  if (!store || !uid) return false;
  try {
    await store.documents.patch({
      name: `${store.parent}/users/${uid}`,
      updateMask: { fieldPaths: ['isSuspended', 'suspendedReason', 'updatedAt'] },
      requestBody: {
        fields: {
          isSuspended: { booleanValue: true },
          suspendedReason: { stringValue: reason.slice(0, 140) },
          updatedAt: { timestampValue: new Date().toISOString() },
        },
      },
    });
    return true;
  } catch (err) {
    console.error(
      '[users] suspend failed:',
      err instanceof Error ? err.message : String(err)
    );
    return false;
  }
}

export async function getUserSettings(uid: string): Promise<{
  language: string;
  notifications: Record<string, unknown>;
} | null> {
  const doc = await getDocByPath(`userSettings/${uid}`);
  if (!doc) return null;
  const notifications =
    doc.data.notifications && typeof doc.data.notifications === 'object'
      ? (doc.data.notifications as Record<string, unknown>)
      : {};
  return {
    language: asString(doc.data.language) || 'en',
    notifications,
  };
}
