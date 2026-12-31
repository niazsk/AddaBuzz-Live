import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import {
  compareHands,
  createDeck,
  cryptoShuffle,
  evaluateHand,
  type GfCard,
  type HandEval,
} from './src/games/goldenFlower/config';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { google } from 'googleapis';
import { extractClientIp, resolveIceServers } from './src/lib/iceServers';
import { FixedWindowRateLimiter, SECURITY_HEADERS } from './src/lib/rateLimit';
import {
  extractBearerToken,
  VerifiedFirebaseUser,
  verifyFirebaseIdToken,
} from './src/lib/firebaseIdToken';
import {
  findFirestoreUserByPlatformId,
  findFirestoreUserByUsername,
  getFirestoreUser,
  getFirestoreUserPrivateEmail,
  isFirestoreAdmin,
  isSyncableUserDoc,
  isUserDirectoryConfigured,
  mapFirestoreUserToRow,
  rowToPublicProfile,
  suspendFirestoreUser,
  walletDebitMatches,
  type FirestoreUserDoc,
} from './src/lib/firestoreUsers';
import { detectProfanity } from './src/lib/profanity';
import {
  betLockKey,
  isValidFoodFeastStake,
  payoutKey,
} from './src/games/foodFeast/config';
import {
  createInitialState as createFoodFeastState,
  placeBet as placeFoodFeastBet,
  prepareRoundCommit,
  publicState as foodFeastPublicState,
  tickRound as tickFoodFeastRound,
  type FoodFeastState,
} from './src/games/foodFeast/engine';
import firebaseConfig from './firebase-applet-config.json';
import { mintAgoraRtcToken } from './server/agoraToken';
import { toAgoraChannel, toAgoraUid } from './src/lib/agoraIds';

const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use((req, res, next) => {
      for (const [header, value] of Object.entries(SECURITY_HEADERS)) {
        res.setHeader(header, value);
      }
      const origin = req.headers.origin;
      const allowedOrigins = new Set(
        [
          'https://addabuzz-live-usa.web.app',
          'https://addabuzz-live-usa.firebaseapp.com',
          // Render-hosted live-state API (SSE, DM, game engines).
          'https://addabuzz-live-620q.onrender.com',
          // Android WebView bundle origin (the APK loads the SPA from here).
          'https://appassets.androidplatform.net',
          process.env.APP_URL?.trim(),
        ].filter((v): v is string => Boolean(v))
      );
      if (
        origin &&
        (allowedOrigins.has(origin) || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin))
      ) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      }
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
      next();
    });

    const apiLimiter = new FixedWindowRateLimiter(120, 60_000);
    app.use('/api/', (req, res, next) => {
      const clientKey = extractClientIp(req.headers, req.socket?.remoteAddress) ?? req.ip ?? 'local';
      const decision = apiLimiter.check(clientKey);
      res.setHeader('X-RateLimit-Remaining', String(decision.remaining));
      if (!decision.allowed) {
        res.status(429).json({ error: 'Too many requests. Please slow down.' });
        return;
      }
      next();
    });

    app.use(express.json({ limit: '64kb' }));

    app.get('/api/health', (_req, res) => {
      const agoraConfigured = Boolean(
        process.env.AGORA_APP_ID?.trim() && process.env.AGORA_APP_CERTIFICATE?.trim()
      );
      const turnConfigured = Boolean(
        process.env.TURNIX_API_TOKEN?.trim() ||
        (process.env.TURN_URL?.trim() &&
          process.env.TURN_USERNAME?.trim() &&
          process.env.TURN_CREDENTIAL?.trim())
      );
      res.json({
        ok: true,
        service: 'addabuzz-live-api',
        agoraConfigured,
        turnConfigured,
        maxGuestSeats: 8,
      });
    });

    app.get('/api/policy/wallet', (_req, res) => {
      res.json({
        currencies: ['COIN', 'DIAMOND'],
        noTopUp: true,
        noRealMoneyPayments: true,
        maxGuestSeats: 8,
      });
    });

    app.post('/api/media/session-token', async (req, res) => {
        const idToken = extractBearerToken(req.headers.authorization);
        if (!idToken) {
          res.status(401).json({ error: 'Missing Firebase Authorization Bearer token.' });
          return;
        }

        let authUser: VerifiedFirebaseUser;
        try {
          authUser = await verifyFirebaseIdToken(idToken, {
            projectId: process.env.FIREBASE_PROJECT_ID?.trim() || firebaseConfig.projectId,
          });
        } catch (err) {
          res.status(401).json({
            error: err instanceof Error ? err.message : 'Invalid Firebase ID token.',
          });
          return;
        }

        const { roomId, uid, role } = req.body ?? {};
        if (
          typeof roomId !== 'string' ||
          !/^[a-zA-Z0-9_-]{3,128}$/.test(roomId) ||
          typeof uid !== 'string' ||
          !/^[a-zA-Z0-9_-]{3,128}$/.test(uid)
        ) {
          res.status(400).json({ error: 'Invalid roomId or uid.' });
          return;
        }

        if (authUser.uid !== uid) {
          res.status(403).json({ error: 'Authenticated user does not match requested uid.' });
          return;
        }

        const safeRole = role === 'host' || role === 'guest' ? role : 'viewer';

        const agoraAppId = process.env.AGORA_APP_ID?.trim();
        const agoraCertificate = process.env.AGORA_APP_CERTIFICATE?.trim();
        // Explicit opt-in only; never allowed in production.
        const allowDevOpenChannel =
          !isProduction && process.env.AGORA_DEV_OPEN_CHANNEL === 'true';

        if (agoraAppId && agoraCertificate) {
          const ttlSeconds = Number(process.env.AGORA_TOKEN_TTL || 3600);
          const session = mintAgoraRtcToken({
            appId: agoraAppId,
            appCertificate: agoraCertificate,
            roomId,
            uid,
            role: safeRole,
            ttlSeconds: Number.isFinite(ttlSeconds) ? ttlSeconds : 3600,
          });
          res.json({
            mode: 'agora',
            appId: agoraAppId,
            channel: session.channel,
            uid: session.agoraUid,
            token: session.token,
            role: safeRole,
          });
          return;
        }

        if (allowDevOpenChannel && agoraAppId) {
          res.json({
            mode: 'agora',
            appId: agoraAppId,
            channel: toAgoraChannel(roomId),
            uid: toAgoraUid(uid),
            token: null,
            role: safeRole,
            message: 'Agora dev open-channel fallback (no certificate configured).',
          });
          return;
        }

        res.json({
          mode: 'local-preview',
          appId: null,
          channel: null,
          uid: null,
          token: null,
          role: safeRole,
          message:
            'Agora credentials are not configured on the server; using local WebRTC camera/microphone preview with Firestore room synchronization.',
        });
      });

      app.post('/api/notifications/send', async (req, res) => {
        const idToken = extractBearerToken(req.headers.authorization);
        if (!idToken) {
          res.status(401).json({ error: 'Missing Firebase Authorization Bearer token.' });
          return;
        }

        try {
          await verifyFirebaseIdToken(idToken, {
            projectId: process.env.FIREBASE_PROJECT_ID?.trim() || firebaseConfig.projectId,
          });
        } catch (err) {
          res.status(401).json({
            error: err instanceof Error ? err.message : 'Invalid Firebase ID token.',
          });
          return;
        }

        try {
          const { token, title, body, data, url } = req.body ?? {};
          if (!token || typeof token !== 'string') {
            res.status(400).json({ error: 'Missing or invalid token.' });
            return;
          }

          const rawKey = process.env.FIREBASE_SERVICE_ACCOUNT_KEY?.trim();
          if (!rawKey) {
            console.warn('[FCM] FIREBASE_SERVICE_ACCOUNT_KEY is not set — push notification skipped.');
            res.status(503).json({
              error: 'Push notifications are not configured on this server.',
              hint: 'Set FIREBASE_SERVICE_ACCOUNT_KEY in your .env file.',
            });
            return;
          }

          let serviceAccount: Record<string, string>;
          try {
            serviceAccount = JSON.parse(rawKey);
          } catch {
            console.error('[FCM] FIREBASE_SERVICE_ACCOUNT_KEY is not valid JSON.');
            res.status(500).json({ error: 'Server FCM configuration is invalid.' });
            return;
          }

          if (!serviceAccount.project_id) {
            console.error('[FCM] Service account JSON is missing project_id.');
            res.status(500).json({ error: 'Server FCM configuration is missing project_id.' });
            return;
          }

          const auth = new google.auth.GoogleAuth({
            credentials: serviceAccount,
            scopes: ['https://www.googleapis.com/auth/firebase.messaging'],
          });
          const authClient = await auth.getClient();
          const accessToken = await authClient.getAccessToken();

          const fcmUrl = `https://fcm.googleapis.com/v1/projects/${serviceAccount.project_id}/messages:send`;
          const response = await fetch(fcmUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify({
              message: {
                token,
                notification: { title: title ?? 'AddaBuzz Live', body: body ?? '' },
                data: { ...data, ...(url ? { url } : {}) },
                android: { priority: 'high' },
                apns: { payload: { aps: { contentAvailable: true } } },
              },
            }),
          });

          if (!response.ok) {
            const err = await response.json();
            res.status(500).json({ error: 'FCM send failed', details: err });
            return;
          }

          res.json({ success: true });
        } catch (err) {
          console.error('FCM send error:', err);
          res.status(500).json({ error: 'Internal server error' });
        }
      });

      // ICE server config endpoint — prefers Turnix.io ephemeral TURN credentials,
      // falling back to static TURN_* env vars or public STUN.
      app.get('/api/rtc/ice-servers', async (req, res) => {
        const roomId = typeof req.query.roomId === 'string' ? req.query.roomId : undefined;
        const result = await resolveIceServers({
          turnixApiToken: process.env.TURNIX_API_TOKEN,
          turnUrl: process.env.TURN_URL,
          turnUsername: process.env.TURN_USERNAME,
          turnCredential: process.env.TURN_CREDENTIAL,
          clientIp: extractClientIp(req.headers, req.socket?.remoteAddress),
          roomId,
          onTurnixError: (err) => {
            console.warn('[RTC] Turnix.io ICE lookup failed, falling back:', err);
          },
        });

        if (result.provider === 'stun-only') {
          console.info(
            '[RTC] TURNIX_API_TOKEN and TURN_* env vars not set — STUN only. Cross-NAT connections may fail.'
          );
        }

        res.json(result);
      });

      if (!isProduction) {
        // Dev: prevent browser/proxy caching from masking fresh Vite output.
        app.use((req, res, next) => {
          const accept = String(req.headers.accept || '');
          if (req.method === 'GET' && accept.includes('text/html')) {
            res.setHeader('Cache-Control', 'no-store');
          }
          next();
        });
      }
    // ── DM proxy: Firebase auth → Supabase (service role) ────────────────
    // The project signs JWTs with asymmetric ES256 keys, so the browser
    // cannot mint a token GoTrue will accept. Instead the API verifies the
    // Firebase ID token and performs DM reads/writes server-side with the
    // service_role key (RLS is bypassed deliberately; authorization is
    // enforced here by checking conversation participants).
    let dmServiceClient: SupabaseClient | null | undefined;
    const dmStreams = new Set<{ uid: string; res: express.Response }>();

    const getDmSupabase = (): SupabaseClient | null => {
      if (dmServiceClient !== undefined) return dmServiceClient;
      const url =
        process.env.SUPABASE_URL?.trim() || process.env.VITE_SUPABASE_URL?.trim();
      const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
      if (url && key) {
        // The DM tables grant nothing to anon/authenticated (strict RLS), so a
        // non-service key fails every query with "permission denied for table
        // ...". Detect it here and say so instead of failing silently later.
        try {
          const payload = JSON.parse(
            Buffer.from(key.split('.')[1] ?? '', 'base64url').toString('utf8')
          ) as { role?: string };
          if (payload.role && payload.role !== 'service_role') {
            console.warn(
              `[DM] SUPABASE_SERVICE_ROLE_KEY has role '${payload.role}' - DM queries will be denied by RLS. Use the service_role key from Supabase project settings.`
            );
          }
        } catch {
          /* not a JWT - Supabase will report the problem itself */
        }
      }
      dmServiceClient =
        url && key
          ? createClient(url, key, {
              auth: { persistSession: false, autoRefreshToken: false },
            })
          : null;
      return dmServiceClient;
    };

    const dmUnavailable = (res: express.Response) =>
      res.status(503).json({
        error: 'DM backend is not configured (SUPABASE_SERVICE_ROLE_KEY missing).',
      });

    /**
     * PostgREST reports unknown columns as PGRST204 / "Could not find the
     * column ... in the schema cache". Used to fall back to a plain message
     * when the optional gift columns have not been migrated yet.
     */
    const isMissingGiftColumnError = (error: { code?: string; message?: string } | null) => {
      if (!error) return false;
      const code = typeof error.code === 'string' ? error.code : '';
      const message = typeof error.message === 'string' ? error.message : '';
      return (
        code === 'PGRST204' ||
        /could not find the column/i.test(message) ||
        /gift_id/i.test(message)
      );
    };

    const requireDmUid = async (
      req: express.Request,
      res: express.Response
    ): Promise<string | null> => {
      const idToken = extractBearerToken(req.headers.authorization);
      if (!idToken) {
        res.status(401).json({ error: 'Missing Firebase Authorization Bearer token.' });
        return null;
      }
      try {
        const user = await verifyFirebaseIdToken(idToken, {
          projectId: process.env.FIREBASE_PROJECT_ID?.trim() || firebaseConfig.projectId,
        });
        return user.uid;
      } catch (err) {
        res.status(401).json({
          error: err instanceof Error ? err.message : 'Invalid Firebase ID token.',
        });
        return null;
      }
    };

    // ── User directory: Firebase profile → Supabase read model ───────────
    // Writes still go to Firestore (rules + wallets unchanged); this API
    // mirrors one profile at a time and serves unlimited platform-ID /
    // username lookup plus paginated search. The table is capped at 3,000
    // rows by a Postgres trigger (supabase/migrations/20261210000000_users.sql).
    const USER_LIMIT_REACHED = /USER_LIMIT_REACHED/i;

    // ── Egress guards ────────────────────────────────────────────────────
    // Never ship whole rows to the app: list only the columns the client
    // actually maps. Keeps payloads (and Supabase egress) small.
    const USER_PUBLIC_COLUMNS = [
      'uid',
      'platform_id',
      'username',
      'display_name',
      'bio',
      'country',
      'gender',
      'account_type',
      'avatar_color',
      'cover_gradient',
      'avatar_url',
      'cover_url',
      'followers_count',
      'following_count',
      'visitors_count',
      'is_online',
      'show_presence',
      'last_active_label',
      'is_new_creator',
      'is_suspended',
      'is_host',
      'super_agent_uid',
      'host_agency_uid',
      'frame_id',
      'name_frame_id',
      'owned_frame_ids',
      'owned_name_frame_ids',
    ].join(',');
    const USER_LOOKUP_COLUMNS = `${USER_PUBLIC_COLUMNS},firestore_updated_at`;
    const CONVERSATION_COLUMNS =
      'id, user_one_id, user_two_id, last_message_text, last_message_at, last_sender_id, unread_count_one, unread_count_two, created_at, updated_at';
    const MESSAGE_COLUMNS_BASE =
      'id, conversation_id, sender_id, receiver_id, content, message_type, media_url, is_read, read_at, created_at';
    const MESSAGE_COLUMNS_GIFT =
      'gift_id, gift_name, gift_currency, gift_amount, gift_recipient_uid, gift_recipient_name, gift_recipient_diamonds';
    const FM_BOARD_COLUMNS =
      'game_type, round_id, seq, config_version, phase, phase_ends_at, result_fruit_id, recent_results, leader_uid, leader_lease_until';
    const FM_BET_COLUMNS =
      'bet_id, round_id, uid, username, fruit_id, stake, multiplier, status, payout, debit_ref, credit_ref, idempotency_key, created_at, settled_at';
    const GF_BOARD_COLUMNS =
      'game_type, round_id, seq, config_version, phase, phase_ends_at, seat_cards, seat_cats, winner_seat, recent_results, leader_uid, leader_lease_until';
    const GF_BET_COLUMNS =
      'bet_id, round_id, uid, username, seat, stake, status, payout, debit_ref, credit_ref, idempotency_key, created_at, settled_at';

    /** Tiny per-process TTL cache for repeated read endpoints. */
    const makeTtlCache = <T,>(ttlMs: number) => {
      let at = 0;
      let value: T | undefined;
      return {
        get(): T | undefined {
          return value !== undefined && Date.now() - at < ttlMs ? value : undefined;
        },
        set(next: T): T {
          at = Date.now();
          value = next;
          return next;
        },
      };
    };

    const isMissingUsersTable = (error: {
      code?: string;
      message?: string;
    } | null): boolean => {
      if (!error) return false;
      const code = String(error.code ?? '');
      const message = String(error.message ?? '');
      return (
        code === '42P01' ||
        code === 'PGRST205' ||
        /relation .*users.* does not exist/i.test(message) ||
        /could not find the table .*users/i.test(message)
      );
    };

    const userDirectoryUnavailable = (res: express.Response, detail?: string) =>
      res.status(503).json({
        error:
          detail ||
          'User directory is not ready. Apply supabase/migrations/20261210000000_users.sql first.',
        code: 'USER_DIRECTORY_NOT_READY',
      });

    const readUserCapacity = async (sb: SupabaseClient) => {
      const { data: limitRow, error: limitError } = await sb
        .from('app_limits')
        .select('value')
        .eq('key', 'user_limit')
        .maybeSingle();
      if (limitError) {
        if (isMissingUsersTable(limitError)) return null;
        throw limitError;
      }
      const { count, error: countError } = await sb
        .from('users')
        .select('uid', { count: 'exact', head: true });
      if (countError) {
        if (isMissingUsersTable(countError)) return null;
        throw countError;
      }
      const limit = Number(limitRow?.value ?? 3000);
      const used = Number(count ?? 0);
      return {
        limit,
        count: used,
        remaining: Math.max(0, limit - used),
        full: used >= limit,
        ready: true,
      };
    };

    const upsertDirectoryUser = async (
      sb: SupabaseClient,
      doc: FirestoreUserDoc
    ): Promise<'inserted' | 'updated' | 'skipped'> => {
      if (!isSyncableUserDoc(doc)) return 'skipped';

      const { data: existing, error: readError } = await sb
        .from('users')
        .select('firestore_updated_at')
        .eq('uid', doc.uid)
        .maybeSingle();
      if (readError && !isMissingUsersTable(readError)) throw readError;

      const existingMs = Date.parse(String(existing?.firestore_updated_at ?? ''));
      const nextMs = Date.parse(String(doc.updateTime ?? ''));
      if (
        Number.isFinite(existingMs) &&
        Number.isFinite(nextMs) &&
        existingMs >= nextMs
      ) {
        return 'skipped';
      }

      const row = mapFirestoreUserToRow(doc);
      const { error: upsertError } = await sb
        .from('users')
        .upsert(row, { onConflict: 'uid' });
      if (upsertError) {
        if (isMissingUsersTable(upsertError)) {
          throw Object.assign(new Error('USER_DIRECTORY_NOT_READY'), {
            code: 'USER_DIRECTORY_NOT_READY',
          });
        }
        if (
          USER_LIMIT_REACHED.test(upsertError.message ?? '') ||
          upsertError.code === 'P0001'
        ) {
          throw Object.assign(new Error('USER_LIMIT_REACHED'), {
            code: 'USER_LIMIT_REACHED',
          });
        }
        throw upsertError;
      }

      // Email lives in userPrivate and is never returned by the API.
      try {
        const email = await getFirestoreUserPrivateEmail(doc.uid);
        if (email) {
          await sb
            .from('user_private')
            .upsert(
              { uid: doc.uid, email, updated_at: new Date().toISOString() },
              { onConflict: 'uid' }
            );
        }
      } catch {
        /* optional mirror — never fail the profile sync for this */
      }

      return existing ? 'updated' : 'inserted';
    };

    const syncDirectoryByUid = async (
      sb: SupabaseClient,
      uid: string
    ): Promise<'inserted' | 'updated' | 'skipped' | 'missing'> => {
      const doc = await getFirestoreUser(uid);
      if (!doc) return 'missing';
      return upsertDirectoryUser(sb, doc);
    };

    const capacityCache = makeTtlCache<Awaited<ReturnType<typeof readUserCapacity>>>(5_000);

    app.get('/api/users/capacity', async (_req, res) => {
      const sb = getDmSupabase();
      if (!sb) return userDirectoryUnavailable(res, 'Supabase is not configured.');
      try {
        const capacity = capacityCache.get() ?? (await readUserCapacity(sb));
        if (!capacity) return userDirectoryUnavailable(res);
        capacityCache.set(capacity);
        res.json(capacity);
      } catch (err) {
        console.error('[users] capacity failed:', err);
        res.status(500).json({ error: 'Could not read user capacity.' });
      }
    });

    app.get('/api/users/lookup', async (req, res) => {
      const callerUid = await requireDmUid(req, res);
      if (!callerUid) return;
      const sb = getDmSupabase();
      if (!sb) return userDirectoryUnavailable(res, 'Supabase is not configured.');

      const raw = String(req.query.q ?? '').trim().replace(/^@+/, '');
      if (!raw) {
        res.status(400).json({ error: 'Missing q (platform ID or username).' });
        return;
      }

      try {
        let row: Record<string, unknown> | null = null;
        const { data, error } = /^\d+$/.test(raw)
          ? await sb
              .from('users')
              .select(USER_LOOKUP_COLUMNS)
              .eq('platform_id', raw)
              .maybeSingle()
          : await sb
              .from('users')
              .select(USER_LOOKUP_COLUMNS)
              .eq('username', raw.toLowerCase())
              .maybeSingle();
        if (error) {
          if (isMissingUsersTable(error)) return userDirectoryUnavailable(res);
          throw error;
        }
        row = (data as unknown as Record<string, unknown> | null) ?? null;

        // Re-read from Firestore when the replica is unknown or stale, so a
        // freshly renamed / promoted user is found immediately.
        const ageMs = row
          ? Date.now() - Date.parse(String(row.firestore_updated_at ?? ''))
          : Number.POSITIVE_INFINITY;
        if (!row || !Number.isFinite(ageMs) || ageMs > 5 * 60 * 1000) {
          const fresh = /^\d+$/.test(raw)
            ? await findFirestoreUserByPlatformId(raw)
            : await findFirestoreUserByUsername(raw);
          if (!fresh) {
            if (row) {
              res.json({ user: rowToPublicProfile(row as never) });
            } else {
              res.status(404).json({ error: 'User not found.' });
            }
            return;
          }
          await upsertDirectoryUser(sb, fresh);
          const { data: refreshed, error: refreshError } = await sb
            .from('users')
            .select(USER_LOOKUP_COLUMNS)
            .eq('uid', fresh.uid)
            .maybeSingle();
          if (refreshError) {
            if (isMissingUsersTable(refreshError)) return userDirectoryUnavailable(res);
            throw refreshError;
          }
          row = (refreshed as unknown as Record<string, unknown> | null) ?? null;
        }

        if (!row) {
          res.status(404).json({ error: 'User not found.' });
          return;
        }
        res.json({ user: rowToPublicProfile(row as never) });
      } catch (err) {
        if ((err as { code?: string })?.code === 'USER_DIRECTORY_NOT_READY') {
          return userDirectoryUnavailable(res);
        }
        if ((err as { code?: string })?.code === 'USER_LIMIT_REACHED') {
          res.status(409).json({
            error: 'AddaBuzz is full (3,000 members). Please try again later.',
          });
          return;
        }
        console.error('[users] lookup failed:', err);
        res.status(500).json({ error: 'User lookup failed.' });
      }
    });

    app.get('/api/users/search', async (req, res) => {
      const callerUid = await requireDmUid(req, res);
      if (!callerUid) return;
      const sb = getDmSupabase();
      if (!sb) return userDirectoryUnavailable(res, 'Supabase is not configured.');

      const raw = String(req.query.q ?? '').trim();
      if (raw.length < 2) {
        res.status(400).json({ error: 'Search needs at least 2 characters.' });
        return;
      }
      const page = Math.max(0, Number(req.query.page ?? 0) || 0);
      const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize ?? 20) || 20));
      const term = raw.replace(/[%_,()*\\]/g, ' ').trim();
      if (!term) {
        res.json({ users: [], page, pageSize, hasMore: false });
        return;
      }

      try {
        const { data, error } = await sb
          .from('users')
          .select(USER_PUBLIC_COLUMNS)
          .eq('is_suspended', false)
          .or(
            `username.ilike.%${term}%,display_name.ilike.%${term}%,platform_id.ilike.%${term}%`
          )
          .order('account_type', { ascending: true })
          .order('display_name', { ascending: true })
          .range(page * pageSize, page * pageSize + pageSize - 1);
        if (error) {
          if (isMissingUsersTable(error)) return userDirectoryUnavailable(res);
          throw error;
        }
        const rows = (data ?? []) as unknown as Record<string, unknown>[];
        res.json({
          users: rows.map((row) => rowToPublicProfile(row as never)),
          page,
          pageSize,
          hasMore: rows.length === pageSize,
        });
      } catch (err) {
        console.error('[users] search failed:', err);
        res.status(500).json({ error: 'User search failed.' });
      }
    });

    app.get('/api/users/me', async (req, res) => {
      const uid = await requireDmUid(req, res);
      if (!uid) return;
      const sb = getDmSupabase();
      if (!sb) return userDirectoryUnavailable(res, 'Supabase is not configured.');
      try {
        const action = await syncDirectoryByUid(sb, uid);
        if (action === 'missing') {
          res.status(404).json({ error: 'Profile not found.' });
          return;
        }
        const { data, error } = await sb
          .from('users')
          .select(USER_PUBLIC_COLUMNS)
          .eq('uid', uid)
          .maybeSingle();
        if (error) {
          if (isMissingUsersTable(error)) return userDirectoryUnavailable(res);
          throw error;
        }
        res.json({ user: data ? rowToPublicProfile(data as never) : null });
      } catch (err) {
        if ((err as { code?: string })?.code === 'USER_DIRECTORY_NOT_READY') {
          return userDirectoryUnavailable(res);
        }
        console.error('[users] me failed:', err);
        res.status(500).json({ error: 'Could not load profile.' });
      }
    });

    app.post('/api/users/sync', async (req, res) => {
      const callerUid = await requireDmUid(req, res);
      if (!callerUid) return;
      const sb = getDmSupabase();
      if (!sb) return userDirectoryUnavailable(res, 'Supabase is not configured.');

      const requested = String((req.body as { uid?: unknown })?.uid ?? '').trim();
      const targetUid = requested || callerUid;
      if (targetUid !== callerUid) {
        const admin = await isFirestoreAdmin(callerUid).catch(() => false);
        if (!admin) {
          res.status(403).json({ error: 'Only admins can sync another user.' });
          return;
        }
      }

      try {
        const action = await syncDirectoryByUid(sb, targetUid);
        if (action === 'missing') {
          res.status(404).json({ error: 'Profile not found in Firestore.' });
          return;
        }
        res.json({ ok: true, uid: targetUid, action });
      } catch (err) {
        if ((err as { code?: string })?.code === 'USER_DIRECTORY_NOT_READY') {
          return userDirectoryUnavailable(res);
        }
        if ((err as { code?: string })?.code === 'USER_LIMIT_REACHED') {
          res.status(409).json({
            error: 'AddaBuzz is full (3,000 members). Please try again later.',
          });
          return;
        }
        console.error('[users] sync failed:', err);
        res.status(500).json({ error: 'Profile sync failed.' });
      }
    });

    app.post('/api/users/delete', async (req, res) => {
      const callerUid = await requireDmUid(req, res);
      if (!callerUid) return;
      const sb = getDmSupabase();
      if (!sb) return userDirectoryUnavailable(res, 'Supabase is not configured.');

      const targetUid = String((req.body as { uid?: unknown })?.uid ?? '').trim() || callerUid;
      if (targetUid !== callerUid) {
        const admin = await isFirestoreAdmin(callerUid).catch(() => false);
        if (!admin) {
          res.status(403).json({ error: 'Only admins can delete another user.' });
          return;
        }
      }

      const { error } = await sb.from('users').delete().eq('uid', targetUid);
      if (error && !isMissingUsersTable(error)) {
        // Best effort: keep the Firestore deletion valid even if the read model
        // cannot be cleaned (e.g. FK from DM rows).
        console.warn('[users] directory delete failed:', error.message);
        res.json({ ok: true, deleted: false, uid: targetUid });
        return;
      }
      res.json({ ok: true, deleted: !error, uid: targetUid });
    });

    if (!isUserDirectoryConfigured()) {
      console.warn(
        '[users] FIREBASE_SERVICE_ACCOUNT_KEY missing — directory lookup will return 503.'
      );
    }

    const broadcastDm = (event: object, uids: string[]) => {
      const data = `data: ${JSON.stringify(event)}\n\n`;
      for (const client of dmStreams) {
        if (uids.includes(client.uid)) client.res.write(data);
      }
    };

    const getConversationRow = async (sb: SupabaseClient, id: string) => {
      const { data, error } = await sb
        .from('conversations')
        .select('id, user_one_id, user_two_id')
        .eq('id', id)
        .maybeSingle();
      if (error) throw error;
      return data as {
        id: string;
        user_one_id: string;
        user_two_id: string;
      } | null;
    };

    const isParticipant = (
      conv: { user_one_id: string; user_two_id: string } | null,
      uid: string
    ) => Boolean(conv && (conv.user_one_id === uid || conv.user_two_id === uid));

    app.get('/api/dm/conversations', async (req, res) => {
      const uid = await requireDmUid(req, res);
      if (!uid) return;
      const sb = getDmSupabase();
      if (!sb) return dmUnavailable(res);
      const { data, error } = await sb
        .from('conversations')
        .select(CONVERSATION_COLUMNS)
        .or(`user_one_id.eq.${uid},user_two_id.eq.${uid}`)
        .order('last_message_at', { ascending: false, nullsFirst: false })
        .limit(200);
      if (error) {
        res.status(500).json({ error: error.message });
        return;
      }
      res.json({ conversations: data ?? [] });
    });

    app.post('/api/dm/conversations', async (req, res) => {
      const uid = await requireDmUid(req, res);
      if (!uid) return;
      const sb = getDmSupabase();
      if (!sb) return dmUnavailable(res);
      const otherUid =
        typeof req.body?.otherUid === 'string' ? req.body.otherUid.trim() : '';
      if (!otherUid || otherUid === uid) {
        res.status(400).json({ error: 'Invalid recipient.' });
        return;
      }
      const userOne = uid < otherUid ? uid : otherUid;
      const userTwo = uid < otherUid ? otherUid : uid;
      const { data, error } = await sb
        .from('conversations')
        .upsert(
          { user_one_id: userOne, user_two_id: userTwo },
          { onConflict: 'user_one_id,user_two_id' }
        )
        .select(CONVERSATION_COLUMNS)
        .single();
      if (error) {
        res.status(500).json({ error: error.message });
        return;
      }
      broadcastDm({ type: 'conversation', row: data }, [userOne, userTwo]);
      res.json({ conversation: data });
    });

    app.get('/api/dm/conversations/:id/messages', async (req, res) => {
      const uid = await requireDmUid(req, res);
      if (!uid) return;
      const sb = getDmSupabase();
      if (!sb) return dmUnavailable(res);
      try {
        const conv = await getConversationRow(sb, req.params.id);
        if (!isParticipant(conv, uid)) {
          res.status(403).json({ error: 'Not a conversation participant.' });
          return;
        }
        const before = typeof req.query.before === 'string' ? req.query.before : '';
        const limit = Number(req.query.limit);
        const capped =
          Number.isFinite(limit) && limit > 0 ? Math.min(limit, 200) : 200;
        const runMessagesQuery = (columns: string) => {
          let query = sb
            .from('messages')
            .select(columns)
            .eq('conversation_id', req.params.id)
            .order('created_at', { ascending: true });
          if (before) query = query.lt('created_at', before);
          return query.limit(capped);
        };
        let { data, error } = await runMessagesQuery(
          `${MESSAGE_COLUMNS_BASE}, ${MESSAGE_COLUMNS_GIFT}`
        );
        if (error && isMissingGiftColumnError(error)) {
          ({ data, error } = await runMessagesQuery(MESSAGE_COLUMNS_BASE));
        }
        if (error) {
          res.status(500).json({ error: error.message });
          return;
        }
        res.json({ messages: data ?? [] });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'DM error.' });
      }
    });

    app.post('/api/dm/conversations/:id/messages', async (req, res) => {
      const uid = await requireDmUid(req, res);
      if (!uid) return;
      const sb = getDmSupabase();
      if (!sb) return dmUnavailable(res);
      try {
        const conv = await getConversationRow(sb, req.params.id);
        if (!isParticipant(conv, uid)) {
          res.status(403).json({ error: 'Not a conversation participant.' });
          return;
        }
        const otherUid = conv!.user_one_id === uid ? conv!.user_two_id : conv!.user_one_id;
        const receiverId =
          typeof req.body?.receiverId === 'string' ? req.body.receiverId.trim() : '';
        if (receiverId !== otherUid) {
          res.status(400).json({ error: 'Invalid recipient for this conversation.' });
          return;
        }
        const content = typeof req.body?.content === 'string' ? req.body.content : '';
        if (!content.trim()) {
          res.status(400).json({ error: 'Empty message.' });
          return;
        }
        const allowedTypes = ['text', 'image', 'voice', 'file', 'gift', 'system'];
        const messageType = allowedTypes.includes(req.body?.messageType)
          ? req.body.messageType
          : 'text';
        const mediaUrl = typeof req.body?.mediaUrl === 'string' ? req.body.mediaUrl : null;

        // Hidden rule: abusive language is blocked and auto-suspends the sender.
        // This runs on the server, so a modified client cannot bypass it.
        if (messageType === 'text' && detectProfanity(content).flagged) {
          await suspendFirestoreUser(uid, 'Automatic: abusive language in DM').catch(
            () => undefined
          );
          res.status(403).json({ error: 'Message blocked: abusive language is not allowed.' });
          return;
        }

        // Gift announcement metadata (message_type = 'gift'). The gift columns
        // are optional in the schema, so the announcement degrades to a plain
        // gift-type message when the migration has not been applied yet.
        const giftInput =
          req.body?.gift && typeof req.body.gift === 'object' ? req.body.gift : null;
        let giftColumns: Record<string, string | number> | null = null;
        if (messageType === 'gift' && giftInput) {
          const giftId = typeof giftInput.giftId === 'string' ? giftInput.giftId.trim() : '';
          const giftName =
            typeof giftInput.giftName === 'string' ? giftInput.giftName.trim() : '';
          const giftCurrency =
            giftInput.giftCurrency === 'DIAMOND' || giftInput.giftCurrency === 'COIN'
              ? giftInput.giftCurrency
              : '';
          const giftAmount = Number(giftInput.giftAmount);
          const giftRecipientUid =
            typeof giftInput.giftRecipientUid === 'string'
              ? giftInput.giftRecipientUid.trim()
              : '';
          const giftRecipientName =
            typeof giftInput.giftRecipientName === 'string'
              ? giftInput.giftRecipientName.trim()
              : '';
          const giftRecipientDiamonds = Number(giftInput.giftRecipientDiamonds);
          const giftIsValid =
            giftId.length > 0 &&
            giftId.length <= 48 &&
            giftName.length > 0 &&
            giftName.length <= 48 &&
            giftCurrency !== '' &&
            Number.isInteger(giftAmount) &&
            giftAmount > 0 &&
            giftRecipientUid === receiverId &&
            giftRecipientName.length <= 64 &&
            Number.isInteger(giftRecipientDiamonds) &&
            giftRecipientDiamonds >= 0;
          if (giftIsValid) {
            giftColumns = {
              gift_id: giftId,
              gift_name: giftName,
              gift_currency: giftCurrency,
              gift_amount: giftAmount,
              gift_recipient_uid: giftRecipientUid,
              gift_recipient_name: giftRecipientName,
              gift_recipient_diamonds: giftRecipientDiamonds,
            };
          }
        }

        const baseRow = {
          conversation_id: conv!.id,
          sender_id: uid,
          receiver_id: receiverId,
          content,
          message_type: messageType,
          media_url: mediaUrl,
        };
        const insertRow = (extra?: Record<string, string | number>) =>
          sb
            .from('messages')
            .insert(extra ? { ...baseRow, ...extra } : baseRow)
            .select(
              extra
                ? `${MESSAGE_COLUMNS_BASE}, ${MESSAGE_COLUMNS_GIFT}`
                : MESSAGE_COLUMNS_BASE
            )
            .single();

        let inserted = giftColumns ? await insertRow(giftColumns) : await insertRow();
        if (giftColumns && inserted.error && isMissingGiftColumnError(inserted.error)) {
          // The gift columns are not in the schema yet — post the
          // announcement as a plain gift-type message instead of failing.
          inserted = await insertRow();
        }
        const { data, error } = inserted;
        if (error) {
          res.status(500).json({ error: error.message });
          return;
        }
        broadcastDm({ type: 'message', row: data }, [uid, receiverId]);
        res.json({ message: data });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'DM error.' });
      }
    });

    app.post('/api/dm/messages/:id/delete', async (req, res) => {
      const uid = await requireDmUid(req, res);
      if (!uid) return;
      const sb = getDmSupabase();
      if (!sb) return dmUnavailable(res);
      const { data: row, error: lookupError } = await sb
        .from('messages')
        .select('sender_id, receiver_id')
        .eq('id', req.params.id)
        .maybeSingle();
      if (lookupError) {
        res.status(500).json({ error: lookupError.message });
        return;
      }
      if (!row) {
        res.status(404).json({ error: 'Message not found.' });
        return;
      }
      if (row.sender_id !== uid) {
        res.status(403).json({ error: 'Only the sender can unsend a message.' });
        return;
      }
      const { error } = await sb.from('messages').delete().eq('id', req.params.id);
      if (error) {
        res.status(500).json({ error: error.message });
        return;
      }
      broadcastDm(
        { type: 'message_deleted', id: req.params.id },
        [row.sender_id, row.receiver_id]
      );
      res.json({ ok: true });
    });

    app.post('/api/dm/conversations/:id/read', async (req, res) => {
      const uid = await requireDmUid(req, res);
      if (!uid) return;
      const sb = getDmSupabase();
      if (!sb) return dmUnavailable(res);
      try {
        const conv = await getConversationRow(sb, req.params.id);
        if (!isParticipant(conv, uid)) {
          res.status(403).json({ error: 'Not a conversation participant.' });
          return;
        }
        await sb
          .from('messages')
          .update({ is_read: true, read_at: new Date().toISOString() })
          .eq('conversation_id', conv!.id)
          .eq('receiver_id', uid)
          .eq('is_read', false);
        const patch =
          conv!.user_one_id === uid ? { unread_count_one: 0 } : { unread_count_two: 0 };
        const { data: updated, error } = await sb
          .from('conversations')
          .update(patch)
          .eq('id', conv!.id)
          .select(CONVERSATION_COLUMNS)
          .single();
        if (error) {
          res.status(500).json({ error: error.message });
          return;
        }
        broadcastDm({ type: 'conversation', row: updated }, [
          conv!.user_one_id,
          conv!.user_two_id,
        ]);
        res.json({ ok: true });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'DM error.' });
      }
    });

    app.get('/api/dm/events', async (req, res) => {
      const uid = await requireDmUid(req, res);
      if (!uid) return;
      if (!getDmSupabase()) return dmUnavailable(res);
      res.status(200);
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders();
      res.write(': connected\n\n');
      const client = { uid, res };
      dmStreams.add(client);
      const heartbeat = setInterval(() => res.write(': ping\n\n'), 20_000);
      req.on('close', () => {
        clearInterval(heartbeat);
        dmStreams.delete(client);
      });
    });

    app.post('/api/dm/typing', async (req, res) => {
      const uid = await requireDmUid(req, res);
      if (!uid) return;
      const sb = getDmSupabase();
      if (!sb) return dmUnavailable(res);
      const conversationId =
        typeof req.body?.conversationId === 'string' ? req.body.conversationId : '';
      if (!conversationId) {
        res.status(400).json({ error: 'Missing conversationId.' });
        return;
      }
      try {
        const conv = await getConversationRow(sb, conversationId);
        if (!isParticipant(conv, uid)) {
          res.status(403).json({ error: 'Not a conversation participant.' });
          return;
        }
        broadcastDm({ type: 'typing', conversationId, uid }, [
          conv!.user_one_id,
          conv!.user_two_id,
        ]);
        res.json({ ok: true });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'DM error.' });
      }
    });



    // ── Fruit Manor: server-authoritative board/bets via service_role ──
    // Wallets stay on Firebase (the browser performs debit/credit with its
    // own Firebase auth); board and bet slips live in Supabase and all of
    // their writes go through SECURITY DEFINER RPCs below.
    const FM_SERVER_ID = `fm-server-${crypto.randomUUID()}`;
    const FM_FIRST_ROUND = 'FM-1041';
    const FM_FIRST_SEQ = 1041;
    const FM_CONFIG_VERSION = 'fm-v1';
    const FM_LEASE_MS = 12_000;
    const FM_PHASE_MS: Record<string, number> = {
      SCHEDULED: 3000,
      OPEN: 20000,
      LOCKED: 1500,
      DRAWN: 4200,
      SETTLING: 1200,
      SETTLED: 5200,
    };
    const FM_FRUITS: { id: string; multiplier: number }[] = [
      { id: 'strawberry', multiplier: 3 },
      { id: 'apple', multiplier: 5 },
      { id: 'banana', multiplier: 6 },
      { id: 'orange', multiplier: 8 },
      { id: 'grapes', multiplier: 10 },
      { id: 'cherries', multiplier: 12 },
      { id: 'watermelon', multiplier: 18 },
      { id: 'plum', multiplier: 38 },
    ];
    const fmStreams = new Set<express.Response>();
    let fmBoardCache = '';
    let fmBetsRows: { roundId: string; rows: Record<string, unknown>[] } = { roundId: '', rows: [] };
    let fmEnsured = false;
    let fmResolvedRound = '';

    const broadcastFm = (event: object) => {
      const data = `data: ${JSON.stringify(event)}\n\n`;
      for (const res of fmStreams) res.write(data);
    };

    const drawFmFruit = (): string => {
      const total = FM_FRUITS.reduce((sum, f) => sum + 1 / f.multiplier, 0);
      let r = Math.random() * total;
      for (const fruit of FM_FRUITS) {
        r -= 1 / fruit.multiplier;
        if (r <= 0) return fruit.id;
      }
      return FM_FRUITS[FM_FRUITS.length - 1].id;
    };

    let fmNextPollAt = 0;
    let fmBusy = false;
    let fmBetsPolledAt = 0;
    let fmBetsRound = '';
    let fmLastSweepAt = 0;

    const fmTick = async () => {
      const sb = getDmSupabase();
      if (!sb || fmBusy) return;
      const now = Date.now();
      // Adaptive polling: re-read the board only around phase boundaries
      // instead of 2.5 Supabase queries every second (which flooded logs).
      if (now < fmNextPollAt) return;
      fmNextPollAt = now + 1_000;
      fmBusy = true;
      try {
        if (!fmEnsured) {
          await sb.rpc('fm_ensure_board', {
            p_round_id: FM_FIRST_ROUND,
            p_seq: FM_FIRST_SEQ,
            p_config_version: FM_CONFIG_VERSION,
            p_phase_ends_at: Date.now() + FM_PHASE_MS.SCHEDULED,
          });
          fmEnsured = true;
        }
        const { data: board, error } = await sb
          .from('fruit_manor_boards')
          .select(FM_BOARD_COLUMNS)
          .eq('game_type', 'fruit_manor')
          .maybeSingle();
        if (error || !board) return;

        const phaseEndsAt = Number(board.phase_ends_at) || 0;
        fmNextPollAt = Math.min(now + 5_000, Math.max(now + 800, phaseEndsAt + 300));

        if (now >= phaseEndsAt + 250) {
          const claimed = await sb.rpc('fm_claim_leadership', {
            p_uid: FM_SERVER_ID,
            p_lease_ms: FM_LEASE_MS,
          });
          if (!claimed.error && claimed.data === true) {
            const phase = String(board.phase);
            let patch: Record<string, unknown> | null = null;
            const recent = Array.isArray(board.recent_results) ? board.recent_results : [];
            if (phase === 'SCHEDULED') {
              patch = { phase: 'OPEN', phaseEndsAt: now + FM_PHASE_MS.OPEN, recentResults: recent };
            } else if (phase === 'OPEN') {
              patch = { phase: 'LOCKED', phaseEndsAt: now + FM_PHASE_MS.LOCKED, recentResults: recent };
            } else if (phase === 'LOCKED') {
              patch = {
                phase: 'DRAWN',
                resultFruitId: drawFmFruit(),
                phaseEndsAt: now + FM_PHASE_MS.DRAWN,
                recentResults: recent,
              };
            } else if (phase === 'DRAWN') {
              patch = { phase: 'SETTLING', phaseEndsAt: now + FM_PHASE_MS.SETTLING, recentResults: recent };
            } else if (phase === 'SETTLING') {
              patch = { phase: 'SETTLED', phaseEndsAt: now + FM_PHASE_MS.SETTLED, recentResults: recent };
            } else if (phase === 'SETTLED' || phase === 'VOIDED') {
              const nextRecent = recent.slice();
              if (phase === 'SETTLED' && board.result_fruit_id) {
                nextRecent.unshift({
                  roundId: board.round_id,
                  seq: board.seq,
                  fruitId: board.result_fruit_id,
                });
              }
              const seq = Number(board.seq) + 1;
              patch = {
                roundId: `FM-${seq}`,
                seq,
                phase: 'SCHEDULED',
                phaseEndsAt: now + FM_PHASE_MS.SCHEDULED,
                resultFruitId: null,
                recentResults: nextRecent.slice(0, 30),
              };
            }
            if (patch) {
              await sb.rpc('fm_advance_board', {
                p_uid: FM_SERVER_ID,
                p_expected_round_id: board.round_id,
                p_expected_phase: phase,
                p_patch: patch,
              });
              // Re-read soon to pick up the authoritative new phase.
              fmNextPollAt = now + 800;
            }
          }
        }

        if (board.result_fruit_id && fmResolvedRound !== String(board.round_id)) {
          // Resolve in any phase, not only DRAWN: a restart between phases
          // must not strand the round's bets. Retry until the RPC succeeds.
          const { error: resolveErr } = await sb.rpc('fm_resolve_bets', {
            p_round_id: board.round_id,
            p_result_fruit_id: board.result_fruit_id,
            p_voided: false,
          });
          if (!resolveErr) fmResolvedRound = String(board.round_id);
        }

        // Reconciliation sweep: resolve ACCEPTED leftovers of finished rounds
        // against the recorded results, refund old orphans, and tidy PENDING
        // rows (refund only when the wallet debit really happened).
        if (now - fmLastSweepAt > 5_000) {
          fmLastSweepAt = now;
          const finished: { roundId: string; fruitId: string }[] = (
            Array.isArray(board.recent_results) ? board.recent_results : []
          )
            .map((r: { roundId?: unknown; fruitId?: unknown }) => ({
              roundId: String(r.roundId ?? ''),
              fruitId: String(r.fruitId ?? ''),
            }))
            .filter((r) => r.roundId && r.fruitId);
          const finishedIds = new Set(finished.map((r) => r.roundId));
          if (finished.length) {
            const { data: leftovers } = await sb
              .from('fruit_manor_bets')
              .select('bet_id, round_id, fruit_id, stake, multiplier')
              .in('round_id', finished.map((r) => r.roundId))
              .eq('status', 'ACCEPTED')
              .limit(50);
            for (const b of leftovers ?? []) {
              const result = finished.find((r) => r.roundId === b.round_id)?.fruitId;
              if (!result) continue;
              const won = b.fruit_id === result;
              await sb
                .from('fruit_manor_bets')
                .update({
                  status: won ? 'WON' : 'LOST',
                  payout: won ? Number(b.stake) * Number(b.multiplier) : 0,
                  settled_at: new Date().toISOString(),
                })
                .eq('bet_id', b.bet_id)
                .eq('status', 'ACCEPTED');
            }
          }
          const cutoff = new Date(now - 15 * 60_000).toISOString();
          const { data: orphans } = await sb
            .from('fruit_manor_bets')
            .select('bet_id, round_id, stake')
            .eq('status', 'ACCEPTED')
            .lt('created_at', cutoff)
            .limit(50);
          for (const b of orphans ?? []) {
            if (finishedIds.has(String(b.round_id)) || String(b.round_id) === String(board.round_id)) {
              continue;
            }
            // Result no longer recorded - refund the stake (client credits it).
            await sb
              .from('fruit_manor_bets')
              .update({ status: 'REFUNDED', payout: Number(b.stake), settled_at: new Date().toISOString() })
              .eq('bet_id', b.bet_id)
              .eq('status', 'ACCEPTED');
          }
          if (isUserDirectoryConfigured()) {
            const { data: stalePending } = await sb
              .from('fruit_manor_bets')
              .select('bet_id, uid, stake, idempotency_key')
              .eq('status', 'PENDING')
              .lt('created_at', cutoff)
              .limit(20);
            for (const b of stalePending ?? []) {
              const txId = String(b.idempotency_key).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 120);
              const paid = await walletDebitMatches(b.uid, txId, Number(b.stake), String(b.idempotency_key));
              await sb
                .from('fruit_manor_bets')
                .update(
                  paid
                    ? { status: 'REFUNDED', payout: Number(b.stake), settled_at: new Date().toISOString() }
                    : { status: 'VOIDED', settled_at: new Date().toISOString() }
                )
                .eq('bet_id', b.bet_id)
                .eq('status', 'PENDING');
            }
          }
        }

        const boardKey = JSON.stringify(board);
        if (boardKey !== fmBoardCache) {
          fmBoardCache = boardKey;
          broadcastFm({ type: 'board', row: board });
        }
        // Bets only change on user actions: poll them every few seconds or
        // when the round changes, never on every tick.
        if (fmBetsRound !== String(board.round_id) || now - fmBetsPolledAt >= 3_000) {
          const roundChanged = fmBetsRound !== String(board.round_id);
          fmBetsRound = String(board.round_id);
          fmBetsPolledAt = now;
          const { data: bets } = await sb
            .from('fruit_manor_bets')
            .select(FM_BET_COLUMNS)
            .eq('round_id', board.round_id)
            .order('created_at');
          const rows = (bets ?? []) as Record<string, unknown>[];
          // Send only the rows that changed: clients merge by bet_id. A new
          // round sends the full list.
          if (roundChanged || fmBetsRows.roundId !== String(board.round_id)) {
            fmBetsRows = { roundId: String(board.round_id), rows };
            broadcastFm({ type: 'bets', roundId: board.round_id, rows });
          } else {
            const prevById = new Map(
              fmBetsRows.rows.map((r) => [String(r.bet_id), JSON.stringify(r)])
            );
            const changed = rows.filter(
              (r) => prevById.get(String(r.bet_id)) !== JSON.stringify(r)
            );
            fmBetsRows = { roundId: String(board.round_id), rows };
            if (changed.length) {
              broadcastFm({ type: 'bets', roundId: board.round_id, rows: changed });
            }
          }
        }
      } catch {
        /* retry on the next tick */
      } finally {
        fmBusy = false;
      }
    };
    setInterval(() => void fmTick(), 400);
    void fmTick();

    const fmBoardApiCache = makeTtlCache<Record<string, unknown> | null>(2_000);

    app.get('/api/fruit-manor/board', async (req, res) => {
      const uid = await requireDmUid(req, res);
      if (!uid) return;
      const sb = getDmSupabase();
      if (!sb) return dmUnavailable(res);
      const cached = fmBoardApiCache.get();
      if (cached !== undefined) {
        res.json({ board: cached });
        return;
      }
      const { data, error } = await sb
        .from('fruit_manor_boards')
        .select(FM_BOARD_COLUMNS)
        .eq('game_type', 'fruit_manor')
        .maybeSingle();
      if (error) {
        res.status(500).json({ error: error.message });
        return;
      }
      res.json({ board: fmBoardApiCache.set((data as Record<string, unknown> | null) ?? null) });
    });

    const fmBetsApiCache = makeTtlCache<{ roundId: string; rows: unknown[] }>(2_000);

    app.get('/api/fruit-manor/bets', async (req, res) => {
      const uid = await requireDmUid(req, res);
      if (!uid) return;
      const sb = getDmSupabase();
      if (!sb) return dmUnavailable(res);
      const roundId = typeof req.query.roundId === 'string' ? req.query.roundId : '';
      if (!roundId) {
        res.status(400).json({ error: 'Missing roundId.' });
        return;
      }
      const cached = fmBetsApiCache.get();
      if (cached && cached.roundId === roundId) {
        res.json({ bets: cached.rows });
        return;
      }
      const { data, error } = await sb
        .from('fruit_manor_bets')
        .select(FM_BET_COLUMNS)
        .eq('round_id', roundId)
        .order('created_at');
      if (error) {
        res.status(500).json({ error: error.message });
        return;
      }
      res.json({ bets: fmBetsApiCache.set({ roundId, rows: data ?? [] }).rows });
    });

    app.get('/api/fruit-manor/bets/uncredited', async (req, res) => {
      const uid = await requireDmUid(req, res);
      if (!uid) return;
      const sb = getDmSupabase();
      if (!sb) return dmUnavailable(res);
      // Wins/refunds are credited by the client; this lets any device finish
      // credits that an earlier session left behind.
      const { data, error } = await sb
        .from('fruit_manor_bets')
        .select(FM_BET_COLUMNS)
        .eq('uid', uid)
        .in('status', ['WON', 'REFUNDED'])
        .is('credit_ref', null)
        .order('created_at')
        .limit(50);
      if (error) {
        res.status(500).json({ error: error.message });
        return;
      }
      res.json({ bets: data ?? [] });
    });

    app.post('/api/fruit-manor/bets/intent', async (req, res) => {
      const uid = await requireDmUid(req, res);
      if (!uid) return;
      const sb = getDmSupabase();
      if (!sb) return dmUnavailable(res);
      const body = req.body ?? {};
      if (body.uid !== uid) {
        res.status(403).json({ error: 'Identity mismatch.' });
        return;
      }
      // Server owns the odds: the fruit's multiplier comes from the server
      // table, never from the client. The stake is capped so a payout can
      // never violate the bet row limit and poison round resolution.
      const fruit = FM_FRUITS.find((f) => f.id === String(body.fruitId ?? ''));
      if (!fruit) {
        res.status(400).json({ error: 'Unknown fruit selection.' });
        return;
      }
      const stake = Number(body.stake);
      if (!Number.isInteger(stake) || stake < 10 || stake * fruit.multiplier > 1_900_000) {
        res.status(400).json({ error: 'Invalid stake for this fruit.' });
        return;
      }
      const { data, error } = await sb.rpc('fm_create_bet_intent', {
        p_bet_id: String(body.betId ?? ''),
        p_uid: uid,
        p_username: String(body.username ?? ''),
        p_fruit_id: fruit.id,
        p_stake: stake,
        p_multiplier: fruit.multiplier,
        p_idempotency_key: String(body.idempotencyKey ?? ''),
      });
      if (error) {
        res.status(400).json({ error: error.message });
        return;
      }
      res.json({ bet: data });
    });

    const fmOwnedBetAction = async (
      req: express.Request,
      res: express.Response,
      rpc: string
    ) => {
      const uid = await requireDmUid(req, res);
      if (!uid) return;
      const sb = getDmSupabase();
      if (!sb) return dmUnavailable(res);
      const betId = String(req.body?.betId ?? '');
      const { data: bet } = await sb
        .from('fruit_manor_bets')
        .select('uid')
        .eq('bet_id', betId)
        .maybeSingle();
      if (!bet || bet.uid !== uid) {
        res.status(403).json({ error: 'Bet not found for this user.' });
        return;
      }
      const args: Record<string, unknown> = { p_bet_id: betId };
      if (rpc === 'fm_confirm_bet') args.p_debit_ref = String(req.body?.debitRef ?? '');
      if (rpc === 'fm_mark_credit') args.p_credit_ref = String(req.body?.creditRef ?? '');
      const { data, error } = await sb.rpc(rpc, args);
      if (error) {
        res.status(500).json({ error: error.message });
        return;
      }
      res.json({ ok: data === true });
    };

    app.post('/api/fruit-manor/bets/confirm', async (req, res) => {
      const uid = await requireDmUid(req, res);
      if (!uid) return;
      const sb = getDmSupabase();
      if (!sb) return dmUnavailable(res);
      const betId = String(req.body?.betId ?? '');
      const debitRef = String(req.body?.debitRef ?? '');
      const { data: bet } = await sb
        .from('fruit_manor_bets')
        .select('uid, stake, idempotency_key')
        .eq('bet_id', betId)
        .maybeSingle();
      if (!bet || bet.uid !== uid) {
        res.status(403).json({ error: 'Bet not found for this user.' });
        return;
      }
      // The wallet debit is written by the client, so verify it really
      // happened with this bet's key before promoting the slip to ACCEPTED.
      const paid = await walletDebitMatches(
        uid,
        debitRef,
        Number(bet.stake),
        String(bet.idempotency_key)
      );
      if (!paid) {
        if (isUserDirectoryConfigured()) {
          res.status(403).json({ error: 'Wallet debit not verified for this bet.' });
          return;
        }
        console.warn(
          '[fruit-manor] FIREBASE_SERVICE_ACCOUNT_KEY missing - confirm allowed without debit verification.'
        );
      }
      const { error } = await sb.rpc('fm_confirm_bet', {
        p_bet_id: betId,
        p_debit_ref: debitRef,
      });
      if (error) {
        res.status(500).json({ error: error.message });
        return;
      }
      res.json({ ok: true });
    });
    app.post('/api/fruit-manor/bets/void', (req, res) =>
      fmOwnedBetAction(req, res, 'fm_void_bet')
    );
    app.post('/api/fruit-manor/bets/refund', (req, res) =>
      fmOwnedBetAction(req, res, 'fm_refund_bet')
    );
    app.post('/api/fruit-manor/bets/mark-credit', (req, res) =>
      fmOwnedBetAction(req, res, 'fm_mark_credit')
    );

    app.get('/api/fruit-manor/events', async (req, res) => {
      const uid = await requireDmUid(req, res);
      if (!uid) return;
      if (!getDmSupabase()) return dmUnavailable(res);
      res.status(200);
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders();
      res.write(': connected\n\n');
      fmStreams.add(res);
      const heartbeat = setInterval(() => res.write(': ping\n\n'), 20_000);
      req.on('close', () => {
        clearInterval(heartbeat);
        fmStreams.delete(res);
      });
    });



    // ── Golden Flower: server-authoritative board/bets via service_role ──
    // Wallets stay on Firebase (browser performs debit/credit with its own
    // Firebase auth); board and bet slips live in Supabase and all of their
    // writes go through SECURITY DEFINER RPCs. The deal/eval logic is
    // imported from src/games/goldenFlower/config so server and client agree.
    const GF_SERVER_ID = `gf-server-${crypto.randomUUID()}`;
    const GF_FIRST_ROUND_ID = 'GF-2001';
    const GF_FIRST_SEQ = 2001;
    const GF_CONFIG_VERSION = 'gf-v2';
    const GF_LEASE_MS = 12_000;
    const GF_OPEN_MS = 20_000;
    const GF_LOCK_MS = 3_500;
    const GF_DRAW_MS = 7_000;
    const GF_SETTLED_MS = 5_000;
    const GF_VOID_MS = 20_000;
    const gfStreams = new Set<express.Response>();
    let gfBoardCache = '';
    let gfBetsRows: { roundId: string; rows: Record<string, unknown>[] } = { roundId: '', rows: [] };
    let gfConfigCache = '';
    let gfEnsured = false;
    let gfResolvedRound = '';

    const broadcastGf = (event: object) => {
      const data = `data: ${JSON.stringify(event)}\n\n`;
      for (const res of gfStreams) res.write(data);
    };

    const gfDealRound = (): {
      seatCards: Record<string, GfCard[]>;
      seatCats: Record<string, string>;
      winnerSeat: number;
    } => {
      const deck = cryptoShuffle(createDeck());
      const seatCards: Record<string, GfCard[]> = {};
      const seatCats: Record<string, string> = {};
      const evals: HandEval[] = [];
      for (let s = 0; s < 3; s++) {
        const cards = deck.slice(s * 3, s * 3 + 3);
        seatCards[String(s)] = cards;
        const ev = evaluateHand(cards);
        evals.push(ev);
        seatCats[String(s)] = ev.name;
      }
      let winnerSeat = 0;
      for (let s = 1; s < 3; s++) {
        if (compareHands(evals[s], evals[winnerSeat]) < 0) winnerSeat = s;
      }
      return { seatCards, seatCats, winnerSeat };
    };

    let gfNextPollAt = 0;
    let gfBusy = false;
    let gfConfigPolledAt = 0;
    let gfBetsPolledAt = 0;
    let gfBetsRound = '';
    let gfLastSweepAt = 0;

    const gfTick = async () => {
      const sb = getDmSupabase();
      if (!sb || gfBusy) return;
      const now = Date.now();
      // Adaptive polling: one board read around each phase boundary instead
      // of 2.5 reads per second. Config/bets are polled far less often.
      if (now < gfNextPollAt) return;
      gfNextPollAt = now + 1_000;
      gfBusy = true;
      try {
        if (!gfEnsured) {
          await sb.rpc('gf_ensure_board', {
            p_round_id: GF_FIRST_ROUND_ID,
            p_seq: GF_FIRST_SEQ,
            p_config_version: GF_CONFIG_VERSION,
            p_phase_ends_at: Date.now() + GF_OPEN_MS,
          });
          gfEnsured = true;
        }
        let config: { enabled: boolean; openMs: number } | null = null;
        if (now - gfConfigPolledAt >= 5_000) {
          gfConfigPolledAt = now;
          const { data: configRow } = await sb
            .from('golden_flower_config')
            .select('enabled, open_ms')
            .eq('id', 'config')
            .maybeSingle();
          config = {
            enabled: configRow ? configRow.enabled !== false : true,
            openMs: configRow ? Number(configRow.open_ms) || GF_OPEN_MS : GF_OPEN_MS,
          };
          const configKey = JSON.stringify(config);
          if (configKey !== gfConfigCache) {
            gfConfigCache = configKey;
            broadcastGf({ type: 'config', config });
          }
        }

        const { data: board, error } = await sb
          .from('golden_flower_boards')
          .select(GF_BOARD_COLUMNS)
          .eq('game_type', 'golden_flower')
          .maybeSingle();
        if (error || !board) return;

        const phaseEndsAt = Number(board.phase_ends_at) || 0;
        gfNextPollAt = Math.min(now + 5_000, Math.max(now + 800, phaseEndsAt + 300));

        if (now >= phaseEndsAt + 250) {
          const claimed = await sb.rpc('gf_claim_leadership', {
            p_uid: GF_SERVER_ID,
            p_lease_ms: GF_LEASE_MS,
          });
          if (!claimed.error && claimed.data === true) {
            const phase = String(board.phase);
            let patch: Record<string, unknown> | null = null;
            if (config && !config.enabled) {
              // Admin pause: void unfinished rounds, stop after settling.
              if (phase === 'OPEN' || phase === 'LOCKED') {
                patch = { phase: 'VOIDED', phaseEndsAt: now + GF_VOID_MS, winnerSeat: null };
              } else if (phase === 'SETTLED') {
                patch = { phase: 'VOIDED', phaseEndsAt: now + GF_VOID_MS };
              } else if (phase === 'DRAWN') {
                patch = { phase: 'SETTLED', phaseEndsAt: now + GF_SETTLED_MS };
              }
            } else if (phase === 'OPEN') {
              patch = { phase: 'LOCKED', phaseEndsAt: now + GF_LOCK_MS };
            } else if (phase === 'LOCKED') {
              const deal = gfDealRound();
              patch = {
                phase: 'DRAWN',
                seatCards: deal.seatCards,
                seatCats: deal.seatCats,
                winnerSeat: deal.winnerSeat,
                phaseEndsAt: now + GF_DRAW_MS,
              };
            } else if (phase === 'DRAWN') {
              patch = { phase: 'SETTLED', phaseEndsAt: now + GF_SETTLED_MS };
            } else if (phase === 'SETTLED' || phase === 'VOIDED') {
              const recent = Array.isArray(board.recent_results) ? board.recent_results : [];
              const nextRecent = recent.slice();
              if (phase === 'SETTLED' && board.winner_seat !== null) {
                nextRecent.unshift({
                  roundId: board.round_id,
                  seq: board.seq,
                  seat: board.winner_seat,
                });
              }
              const seq = Number(board.seq) + 1;
              // Note: seatCards/seatCats/winnerSeat are cleared right after via
              // gf_clear_cards — JSON null keys inside this patch are rejected
              // by the deployed gf_advance_board.
              patch = {
                roundId: `GF-${seq}`,
                seq,
                phase: 'OPEN',
                phaseEndsAt: now + (config?.openMs ?? GF_OPEN_MS),
                recentResults: nextRecent.slice(0, 30),
              };
            }
            if (patch) {
              const advanced = await sb.rpc('gf_advance_board', {
                p_uid: GF_SERVER_ID,
                p_expected_round_id: board.round_id,
                p_expected_phase: phase,
                p_patch: patch,
              });
              if (
                !advanced.error &&
                advanced.data === true &&
                (phase === 'SETTLED' || phase === 'VOIDED')
              ) {
                await sb.rpc('gf_clear_cards', {
                  p_uid: GF_SERVER_ID,
                  p_expected_round_id: patch.roundId,
                });
              }
              gfNextPollAt = now + 800;
            }
          }
        }

        if (board.winner_seat !== null && gfResolvedRound !== String(board.round_id)) {
          // Resolve in any phase and retry until it succeeds: a restart
          // between DRAWN and resolve must not strand the round's bets.
          const { error: resolveErr } = await sb.rpc('gf_resolve_bets', {
            p_round_id: board.round_id,
            p_winner_seat: board.winner_seat,
            p_voided: false,
          });
          if (!resolveErr) gfResolvedRound = String(board.round_id);
        }

        // Reconciliation sweep: resolve ACCEPTED leftovers of finished rounds
        // against the recorded winners, refund old orphans, and tidy PENDING
        // rows (refund only when the wallet debit really happened).
        if (now - gfLastSweepAt > 5_000) {
          gfLastSweepAt = now;
          const finished: { roundId: string; seat: number }[] = (
            Array.isArray(board.recent_results) ? board.recent_results : []
          )
            .map((r: { roundId?: unknown; seat?: unknown }) => ({
              roundId: String(r.roundId ?? ''),
              seat: Number(r.seat ?? -1),
            }))
            .filter((r) => r.roundId && r.seat >= 0);
          const finishedIds = new Set(finished.map((r) => r.roundId));
          if (finished.length) {
            const { data: leftovers } = await sb
              .from('golden_flower_bets')
              .select('bet_id, round_id, seat, stake')
              .in('round_id', finished.map((r) => r.roundId))
              .eq('status', 'ACCEPTED')
              .limit(50);
            for (const b of leftovers ?? []) {
              const winnerSeat = finished.find((r) => r.roundId === b.round_id)?.seat;
              if (winnerSeat === undefined) continue;
              const won = Number(b.seat) === winnerSeat;
              await sb
                .from('golden_flower_bets')
                .update({
                  status: won ? 'WON' : 'LOST',
                  payout: won ? Math.floor((Number(b.stake) * 298) / 100) : 0,
                  settled_at: new Date().toISOString(),
                })
                .eq('bet_id', b.bet_id)
                .eq('status', 'ACCEPTED');
            }
          }
          const cutoff = new Date(now - 15 * 60_000).toISOString();
          const { data: orphans } = await sb
            .from('golden_flower_bets')
            .select('bet_id, round_id, stake')
            .eq('status', 'ACCEPTED')
            .lt('created_at', cutoff)
            .limit(50);
          for (const b of orphans ?? []) {
            if (finishedIds.has(String(b.round_id)) || String(b.round_id) === String(board.round_id)) {
              continue;
            }
            // Result no longer recorded - refund the stake (client credits it).
            await sb
              .from('golden_flower_bets')
              .update({ status: 'REFUNDED', payout: Number(b.stake), settled_at: new Date().toISOString() })
              .eq('bet_id', b.bet_id)
              .eq('status', 'ACCEPTED');
          }
          if (isUserDirectoryConfigured()) {
            const { data: stalePending } = await sb
              .from('golden_flower_bets')
              .select('bet_id, uid, stake, idempotency_key')
              .eq('status', 'PENDING')
              .lt('created_at', cutoff)
              .limit(20);
            for (const b of stalePending ?? []) {
              const txId = String(b.idempotency_key).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 120);
              const paid = await walletDebitMatches(b.uid, txId, Number(b.stake), String(b.idempotency_key));
              await sb
                .from('golden_flower_bets')
                .update(
                  paid
                    ? { status: 'REFUNDED', payout: Number(b.stake), settled_at: new Date().toISOString() }
                    : { status: 'VOIDED', settled_at: new Date().toISOString() }
                )
                .eq('bet_id', b.bet_id)
                .eq('status', 'PENDING');
            }
          }
        }

        const boardKey = JSON.stringify(board);
        if (boardKey !== gfBoardCache) {
          gfBoardCache = boardKey;
          broadcastGf({ type: 'board', row: board });
        }
        if (gfBetsRound !== String(board.round_id) || now - gfBetsPolledAt >= 3_000) {
          const roundChanged = gfBetsRound !== String(board.round_id);
          gfBetsRound = String(board.round_id);
          gfBetsPolledAt = now;
          const { data: bets } = await sb
            .from('golden_flower_bets')
            .select(GF_BET_COLUMNS)
            .eq('round_id', board.round_id)
            .order('created_at');
          const rows = (bets ?? []) as Record<string, unknown>[];
          // Send only the rows that changed: clients merge by bet_id. A new
          // round sends the full list.
          if (roundChanged || gfBetsRows.roundId !== String(board.round_id)) {
            gfBetsRows = { roundId: String(board.round_id), rows };
            broadcastGf({ type: 'bets', roundId: board.round_id, rows });
          } else {
            const prevById = new Map(
              gfBetsRows.rows.map((r) => [String(r.bet_id), JSON.stringify(r)])
            );
            const changed = rows.filter(
              (r) => prevById.get(String(r.bet_id)) !== JSON.stringify(r)
            );
            gfBetsRows = { roundId: String(board.round_id), rows };
            if (changed.length) {
              broadcastGf({ type: 'bets', roundId: board.round_id, rows: changed });
            }
          }
        }
      } catch {
        /* retry on the next tick */
      } finally {
        gfBusy = false;
      }
    };
    setInterval(() => void gfTick(), 400);
    void gfTick();

    const gfBoardApiCache = makeTtlCache<Record<string, unknown> | null>(2_000);

    app.get('/api/golden-flower/board', async (req, res) => {
      const uid = await requireDmUid(req, res);
      if (!uid) return;
      const sb = getDmSupabase();
      if (!sb) return dmUnavailable(res);
      const cached = gfBoardApiCache.get();
      if (cached !== undefined) {
        res.json({ board: cached });
        return;
      }
      const { data, error } = await sb
        .from('golden_flower_boards')
        .select(GF_BOARD_COLUMNS)
        .eq('game_type', 'golden_flower')
        .maybeSingle();
      if (error) {
        res.status(500).json({ error: error.message });
        return;
      }
      res.json({ board: gfBoardApiCache.set((data as Record<string, unknown> | null) ?? null) });
    });

    const gfBetsApiCache = makeTtlCache<{ roundId: string; rows: unknown[] }>(2_000);

    app.get('/api/golden-flower/bets', async (req, res) => {
      const uid = await requireDmUid(req, res);
      if (!uid) return;
      const sb = getDmSupabase();
      if (!sb) return dmUnavailable(res);
      const roundId = typeof req.query.roundId === 'string' ? req.query.roundId : '';
      if (!roundId) {
        res.status(400).json({ error: 'Missing roundId.' });
        return;
      }
      const cached = gfBetsApiCache.get();
      if (cached && cached.roundId === roundId) {
        res.json({ bets: cached.rows });
        return;
      }
      const { data, error } = await sb
        .from('golden_flower_bets')
        .select(GF_BET_COLUMNS)
        .eq('round_id', roundId)
        .order('created_at');
      if (error) {
        res.status(500).json({ error: error.message });
        return;
      }
      res.json({ bets: gfBetsApiCache.set({ roundId, rows: data ?? [] }).rows });
    });

    app.get('/api/golden-flower/bets/uncredited', async (req, res) => {
      const uid = await requireDmUid(req, res);
      if (!uid) return;
      const sb = getDmSupabase();
      if (!sb) return dmUnavailable(res);
      // Wins/refunds are credited by the client; this lets any device finish
      // credits that an earlier session left behind.
      const { data, error } = await sb
        .from('golden_flower_bets')
        .select(GF_BET_COLUMNS)
        .eq('uid', uid)
        .in('status', ['WON', 'REFUNDED'])
        .is('credit_ref', null)
        .order('created_at')
        .limit(50);
      if (error) {
        res.status(500).json({ error: error.message });
        return;
      }
      res.json({ bets: data ?? [] });
    });

    app.get('/api/golden-flower/config', async (req, res) => {
      const uid = await requireDmUid(req, res);
      if (!uid) return;
      const sb = getDmSupabase();
      if (!sb) return dmUnavailable(res);
      const { data, error } = await sb
        .from('golden_flower_config')
        .select('enabled, open_ms')
        .eq('id', 'config')
        .maybeSingle();
      if (error) {
        res.status(500).json({ error: error.message });
        return;
      }
      res.json({
        config: {
          enabled: data ? data.enabled !== false : true,
          openMs: data ? Number(data.open_ms) || GF_OPEN_MS : GF_OPEN_MS,
        },
      });
    });

    app.post('/api/golden-flower/config', async (req, res) => {
      const idToken = extractBearerToken(req.headers.authorization);
      if (!idToken) {
        res.status(401).json({ error: 'Missing Firebase Authorization Bearer token.' });
        return;
      }
      let adminEmail: string | null = null;
      try {
        const adminUser = await verifyFirebaseIdToken(idToken, {
          projectId: process.env.FIREBASE_PROJECT_ID?.trim() || firebaseConfig.projectId,
        });
        adminEmail = adminUser.email ?? null;
      } catch {
        res.status(401).json({ error: 'Invalid Firebase ID token.' });
        return;
      }
      if (!adminEmail || !['niazskapp@gmail.com', 'fayselsk@gmail.com'].includes(adminEmail)) {
        res.status(403).json({ error: 'Admin only.' });
        return;
      }
      const sb = getDmSupabase();
      if (!sb) return dmUnavailable(res);
      const body = req.body ?? {};
      const enabled = body.enabled !== false;
      const openMs = Math.min(Math.max(Number(body.openMs) || 20000, 3000), 120000);
      const { error } = await sb
        .from('golden_flower_config')
        .update({ enabled, open_ms: openMs, updated_by: adminEmail, updated_at: new Date().toISOString() })
        .eq('id', 'config');
      if (error) {
        res.status(500).json({ error: error.message });
        return;
      }
      res.json({ ok: true, config: { enabled, openMs } });
    });

    app.post('/api/golden-flower/bets/intent', async (req, res) => {
      const uid = await requireDmUid(req, res);
      if (!uid) return;
      const sb = getDmSupabase();
      if (!sb) return dmUnavailable(res);
      const body = req.body ?? {};
      if (body.uid !== uid) {
        res.status(403).json({ error: 'Identity mismatch.' });
        return;
      }
      const { data, error } = await sb.rpc('gf_create_bet_intent', {
        p_bet_id: String(body.betId ?? ''),
        p_uid: uid,
        p_username: String(body.username ?? ''),
        p_seat: Number(body.seat),
        p_stake: Number(body.stake),
        p_idempotency_key: String(body.idempotencyKey ?? ''),
      });
      if (error) {
        res.status(400).json({ error: error.message });
        return;
      }
      res.json({ bet: data });
    });

    const gfOwnedBetAction = async (
      req: express.Request,
      res: express.Response,
      rpc: string
    ) => {
      const uid = await requireDmUid(req, res);
      if (!uid) return;
      const sb = getDmSupabase();
      if (!sb) return dmUnavailable(res);
      const betId = String(req.body?.betId ?? '');
      const { data: bet } = await sb
        .from('golden_flower_bets')
        .select('uid')
        .eq('bet_id', betId)
        .maybeSingle();
      if (!bet || bet.uid !== uid) {
        res.status(403).json({ error: 'Bet not found for this user.' });
        return;
      }
      const args: Record<string, unknown> = { p_bet_id: betId };
      if (rpc === 'gf_confirm_bet') args.p_debit_ref = String(req.body?.debitRef ?? '');
      if (rpc === 'gf_mark_credit') args.p_credit_ref = String(req.body?.creditRef ?? '');
      const { error } = await sb.rpc(rpc, args);
      if (error) {
        res.status(500).json({ error: error.message });
        return;
      }
      res.json({ ok: true });
    };

    app.post('/api/golden-flower/bets/confirm', (req, res) =>
      gfOwnedBetAction(req, res, 'gf_confirm_bet')
    );
    app.post('/api/golden-flower/bets/void', (req, res) =>
      gfOwnedBetAction(req, res, 'gf_void_bet')
    );
    app.post('/api/golden-flower/bets/refund', (req, res) =>
      gfOwnedBetAction(req, res, 'gf_refund_bet')
    );
    app.post('/api/golden-flower/bets/mark-credit', (req, res) =>
      gfOwnedBetAction(req, res, 'gf_mark_credit')
    );

    app.get('/api/golden-flower/events', async (req, res) => {
      const uid = await requireDmUid(req, res);
      if (!uid) return;
      if (!getDmSupabase()) return dmUnavailable(res);
      res.status(200);
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders();
      res.write(': connected\n\n');
      gfStreams.add(res);
      const heartbeat = setInterval(() => res.write(': ping\n\n'), 20_000);
      req.on('close', () => {
        clearInterval(heartbeat);
        gfStreams.delete(res);
      });
    });

    // ── Food Feast Arena: shared-board live game (server-authoritative) ──
    // The round ticker, draw and settlement snapshot live here; the client
    // only renders state and settles its own wallet idempotently.
    // ===== Food Feast Arena: server-authoritative shared-board engine =====
    // Server owns round ticker, commit-reveal RNG, wallet escrow/debit,
    // idempotent payouts and state persistence.
    const ffRawKey = process.env.FIREBASE_SERVICE_ACCOUNT_KEY?.trim();
    const ffProjectId = process.env.FIREBASE_PROJECT_ID?.trim() || firebaseConfig.projectId;
    const ffDatabaseId =
      process.env.FIRESTORE_DATABASE_ID?.trim() || firebaseConfig.firestoreDatabaseId;
    const ffParent = `projects/${ffProjectId}/databases/${ffDatabaseId}/documents`;
    const ffBase = `https://firestore.googleapis.com/v1/${ffParent}`;
    const ffAuth = ffRawKey
      ? new google.auth.GoogleAuth({
          credentials: JSON.parse(ffRawKey) as never,
          scopes: ['https://www.googleapis.com/auth/datastore'],
        })
      : null;
    let ffToken = '';
    let ffTokenExp = 0;
    const ffHeaders = async (): Promise<Record<string, string>> => {
      if (!ffAuth) throw new Error('Food Feast server wallet is not configured.');
      if (!ffToken || Date.now() >= ffTokenExp) {
        const client = await ffAuth.getClient();
        const access = await client.getAccessToken();
        if (!access.token) throw new Error('Food Feast server auth failed.');
        ffToken = access.token;
        ffTokenExp = Date.now() + 45 * 60_000;
      }
      return { Authorization: `Bearer ${ffToken}`, 'Content-Type': 'application/json' };
    };
    const ffEncode = (value: unknown): Record<string, unknown> => {
      if (typeof value === 'string') return { stringValue: value };
      if (typeof value === 'number') {
        return Number.isInteger(value)
          ? { integerValue: String(value) }
          : { doubleValue: value };
      }
      if (typeof value === 'boolean') return { booleanValue: value };
      if (value === null || value === undefined) return { nullValue: null };
      if (Array.isArray(value)) {
        return { arrayValue: { values: value.map((v) => ffEncode(v)) } };
      }
      const fields: Record<string, unknown> = {};
      for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
        fields[key] = ffEncode(v);
      }
      return { mapValue: { fields } };
    };
    const ffDecode = (value: unknown): unknown => {
      const v = value as Record<string, unknown> | null;
      if (!v || typeof v !== 'object') return null;
      if ('stringValue' in v) return v.stringValue;
      if ('integerValue' in v) return Number(v.integerValue);
      if ('doubleValue' in v) return Number(v.doubleValue);
      if ('booleanValue' in v) return Boolean(v.booleanValue);
      if ('nullValue' in v) return null;
      if ('mapValue' in v) {
        const out: Record<string, unknown> = {};
        const map = v.mapValue as { fields?: Record<string, unknown> } | undefined;
        for (const [key, x] of Object.entries(map?.fields ?? {})) out[key] = ffDecode(x);
        return out;
      }
      if ('arrayValue' in v) {
        const arr = v.arrayValue as { values?: unknown[] } | undefined;
        return (arr?.values ?? []).map((x) => ffDecode(x));
      }
      return null;
    };
    const ffDocFields = (data: Record<string, unknown>) => ({
      fields: Object.fromEntries(
        Object.entries(data).map(([key, value]) => [key, ffEncode(value)])
      ),
    });
    const ffGetDoc = async (docPath: string): Promise<Record<string, unknown> | null> => {
      const res = await fetch(`${ffBase}/${docPath}`, { headers: await ffHeaders() });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`Food Feast read failed (${res.status}).`);
      const body = (await res.json()) as { fields?: Record<string, unknown> };
      if (!body.fields) return null;
      return Object.fromEntries(
        Object.entries(body.fields).map(([key, value]) => [key, ffDecode(value)])
      );
    };
    /** Idempotent document creation: true only when newly created. */
    const ffCreateReceipt = async (
      docPath: string,
      data: Record<string, unknown>
    ): Promise<boolean> => {
      const res = await fetch(`${ffBase}/${docPath}?currentDocument.exists=false`, {
        method: 'PATCH',
        headers: await ffHeaders(),
        body: JSON.stringify(ffDocFields(data)),
      });
      if (res.status === 409) return false;
      if (!res.ok) throw new Error(`Food Feast receipt failed (${res.status}).`);
      return true;
    };
    const ffPatchDoc = async (
      docPath: string,
      data: Record<string, unknown>,
      mask: string[]
    ): Promise<void> => {
      const query = mask.map((field) => `updateMask.fieldPaths=${encodeURIComponent(field)}`).join('&');
      const res = await fetch(`${ffBase}/${docPath}?${query}`, {
        method: 'PATCH',
        headers: await ffHeaders(),
        body: JSON.stringify(ffDocFields(data)),
      });
      if (!res.ok) throw new Error(`Food Feast wallet write failed (${res.status}).`);
    };
    const ffLedgerEntry = (
      uid: string,
      amount: number,
      direction: 'DEBIT' | 'CREDIT',
      reason: string,
      idempotencyKey: string,
      transactionId: string
    ) => ({
      transactionId,
      uid,
      currency: 'COIN',
      direction,
      amount,
      reason: reason.slice(0, 160),
      idempotencyKey,
      createdAt: new Date().toISOString(),
    });
    const ffDebitWallet = async (
      uid: string,
      amount: number,
      reason: string,
      idempotencyKey: string
    ): Promise<void> => {
      const txId = crypto.createHash('sha256').update(idempotencyKey).digest('hex').slice(0, 64);
      const txPath = `wallets/${uid}/transactions/${txId}`;
      if (await ffGetDoc(txPath)) return;
      const wallet = await ffGetDoc(`wallets/${uid}`);
      if (!wallet) throw new Error('Wallet not initialized.');
      const coins = Number(wallet.coinBalance ?? 0);
      if (coins < amount) {
        throw new Error(`Insufficient Coins (need ${amount.toLocaleString('en-US')}).`);
      }
      const created = await ffCreateReceipt(
        txPath,
        ffLedgerEntry(uid, amount, 'DEBIT', reason, idempotencyKey, txId)
      );
      if (!created) return;
      try {
        await ffPatchDoc(
          `wallets/${uid}`,
          { coinBalance: coins - amount, updatedAt: new Date().toISOString() },
          ['coinBalance', 'updatedAt']
        );
      } catch (err) {
        await ffCreateReceipt(
          `wallets/${uid}/transactions/${txId}_rev`,
          ffLedgerEntry(uid, amount, 'CREDIT', 'Food Feast debit rollback', `${idempotencyKey}_rev`, `${txId}_rev`)
        );
        await ffPatchDoc(
          `wallets/${uid}`,
          { coinBalance: coins, updatedAt: new Date().toISOString() },
          ['coinBalance', 'updatedAt']
        ).catch(() => undefined);
        throw err;
      }
    };
    const ffCreditWallet = async (
      uid: string,
      amount: number,
      reason: string,
      idempotencyKey: string
    ): Promise<void> => {
      if (amount <= 0) return;
      const txId = crypto.createHash('sha256').update(idempotencyKey).digest('hex').slice(0, 64);
      const txPath = `wallets/${uid}/transactions/${txId}`;
      const created = await ffCreateReceipt(
        txPath,
        ffLedgerEntry(uid, amount, 'CREDIT', reason, idempotencyKey, txId)
      );
      const wallet = await ffGetDoc(`wallets/${uid}`);
      if (!wallet) return;
      const coins = Number(wallet.coinBalance ?? 0);
      await ffPatchDoc(
        `wallets/${uid}`,
        {
          coinBalance: coins + (created ? amount : 0),
          lastGameTxId: txId,
          updatedAt: new Date().toISOString(),
        },
        ['coinBalance', 'lastGameTxId', 'updatedAt']
      );
    };

    const ffEpoch = String(Date.now());
    const ffRandomRoll = () => crypto.randomInt(0, 1_000_000_000) / 1_000_000_000;
    const ffRandomSalt = () => crypto.randomBytes(16).toString('hex');
    const ffPersistState = (state: FoodFeastState) => {
      void ffCreateReceipt('gameStates/foodFeast', { stateJson: JSON.stringify(state) })
        .then((created) =>
          created
            ? undefined
            : ffPatchDoc('gameStates/foodFeast', { stateJson: JSON.stringify(state) }, ['stateJson'])
        )
        .catch(() => undefined);
    };
    const ffOpenRoundCommit = (state: FoodFeastState): FoodFeastState => {
      const committed = prepareRoundCommit(state, ffRandomRoll(), ffRandomSalt());
      ffPersistState(committed);
      return committed;
    };
    let foodFeastState: FoodFeastState = ffOpenRoundCommit(
      createFoodFeastState(Date.now(), ffEpoch)
    );
    if (ffAuth) {
      void ffGetDoc('gameStates/foodFeast')
        .then((saved) => {
          if (!saved || typeof saved.stateJson !== 'string') return;
          const parsed = JSON.parse(saved.stateJson) as FoodFeastState;
          if (
            parsed &&
            typeof parsed.roundId === 'string' &&
            parsed.roundId.startsWith(`FF-${ffEpoch}-`) &&
            typeof parsed.endsAt === 'number'
          ) {
            foodFeastState = parsed;
          }
        })
        .catch(() => undefined);
    }
    let ffTicking = false;
    setInterval(() => {
      if (ffTicking || !ffAuth) return;
      ffTicking = true;
      void (async () => {
        try {
          const now = Date.now();
          const prev = foodFeastState;
          const next = tickFoodFeastRound(prev, now, ffRandomRoll(), ffRandomSalt());
          if (next === prev) return;
          if (prev.phase === 'DRAWING' && next.phase === 'RESULT') {
            for (const s of next.settlements) {
              await ffCreditWallet(
                s.uid,
                s.payout + s.jackpot,
                `Food Feast win (${s.foodId})`,
                payoutKey(next.roundId, s.uid)
              );
            }
          }
          if (next.roundId !== prev.roundId) {
            foodFeastState = ffOpenRoundCommit(next);
          } else {
            foodFeastState = next;
            ffPersistState(next);
          }
        } catch {
          /* keep last known state; next tick retries */
        } finally {
          ffTicking = false;
        }
      })();
    }, 500);

    app.get('/api/games/food-feast/state', async (req, res) => {
      let uid: string | undefined;
      const token = extractBearerToken(req.headers.authorization);
      if (token) {
        try {
          const user = await verifyFirebaseIdToken(token, {
            projectId: ffProjectId,
          });
          uid = user.uid;
        } catch {
          uid = undefined;
        }
      }
      res.json(foodFeastPublicState(foodFeastState, uid));
    });

    app.post('/api/games/food-feast/bet', async (req, res) => {
      const uid = await requireDmUid(req, res);
      if (!uid) return;
      if (!ffAuth) {
        res.status(503).json({ error: 'Food Feast server wallet is not configured.' });
        return;
      }
      const { foodId, stake, betKey } = req.body ?? {};
      if (!isValidFoodFeastStake(stake)) {
        res.status(400).json({ error: 'Stake must be one of the allowed chip amounts.' });
        return;
      }
      const expectedKey = betLockKey(foodFeastState.roundId, uid, String(foodId ?? ''));
      if (typeof betKey !== 'string' || betKey !== expectedKey) {
        res.status(400).json({ error: 'Invalid bet key.' });
        return;
      }
      try {
        // Validate preconditions before touching the wallet, then debit once
        // under the idempotent betKey and commit the in-memory bet.
        if (foodFeastState.phase !== 'BETTING') {
          res.status(409).json({ error: 'Betting is closed for this round.' });
          return;
        }
        if (foodFeastState.bets.some((b) => b.betKey === betKey)) {
          res.json({ ok: true, roundId: foodFeastState.roundId });
          return;
        }
        if (
          foodFeastState.bets.some(
            (b) => b.uid === uid && b.foodId === String(foodId)
          )
        ) {
          res.status(409).json({ error: 'You already bet on this food - pick another.' });
          return;
        }
        await ffDebitWallet(uid, stake, `Food Feast bet (${foodId})`, betKey);
        const result = placeFoodFeastBet(foodFeastState, {
          uid,
          foodId: String(foodId),
          stake,
          betKey,
        });
        if (!result.ok) {
          await ffCreditWallet(
            uid,
            stake,
            'Food Feast bet rolled back',
            `${betKey}_refund`
          );
          res.status(409).json({ error: result.reason });
          return;
        }
        foodFeastState = result.state;
        ffPersistState(foodFeastState);
        res.json({ ok: true, roundId: foodFeastState.roundId });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not place the bet.';
        const status = /Insufficient|Wallet not/i.test(msg) ? 409 : 500;
        res.status(status).json({ error: msg });
      }
    });


      // Static SPA serving only in production; dev mounts Vite AFTER all API routes.
      if (isProduction) {
        const distDir = path.resolve(process.cwd(), 'dist');
        app.use(express.static(distDir));
        app.get('*', (req, res, next) => {
          if (req.path.startsWith('/api/')) {
            next();
            return;
          }
          const indexHtml = path.join(distDir, 'index.html');
          if (fs.existsSync(indexHtml)) {
            res.sendFile(indexHtml);
          } else {
            res.status(404).send('Build output not found. Run npm run build.');
          }
        });
      } else {
        const { createServer: createViteServer } = await import('vite');
        const vite = await createViteServer({
          server: { middlewareMode: true },
          appType: 'spa',
        });
        app.use(vite.middlewares);
      }

      app.listen(PORT, '0.0.0.0', () => {
        console.log(`AddaBuzz Live server listening on http://0.0.0.0:${PORT}`);
      });
    }

startServer().catch((err) => {
      console.error('Failed to start AddaBuzz Live server:', err);
      process.exit(1);
    });
