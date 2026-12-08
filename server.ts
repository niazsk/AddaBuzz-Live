import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { google } from 'googleapis';
import { extractClientIp, resolveIceServers } from './src/lib/iceServers';
import { FixedWindowRateLimiter, SECURITY_HEADERS } from './src/lib/rateLimit';
import {
  extractBearerToken,
  VerifiedFirebaseUser,
  verifyFirebaseIdToken,
} from './src/lib/firebaseIdToken';
import firebaseConfig from './firebase-applet-config.json';

const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;
const isProduction = process.env.NODE_ENV === 'production';

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function createLiveKitJwt(params: {
  apiKey: string;
  apiSecret: string;
  identity: string;
  name: string;
  roomId: string;
  canPublish: boolean;
}): string {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: params.apiKey,
      sub: params.identity,
      name: params.name,
      nbf: now - 5,
      exp: now + 3600,
      jti: crypto.randomUUID(),
      video: {
        roomJoin: true,
        room: params.roomId,
        canPublish: params.canPublish,
        canSubscribe: true,
        canPublishData: true,
      },
    })
  );
  const signature = crypto
    .createHmac('sha256', params.apiSecret)
    .update(`${header}.${payload}`)
    .digest();
  return `${header}.${payload}.${base64UrlEncode(signature)}`;
}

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
      const sfuUrl = process.env.LIVEKIT_URL?.trim() || process.env.OPENVIDU_URL?.trim();
      const sfuConfigured = Boolean(
        sfuUrl &&
        process.env.LIVEKIT_API_KEY?.trim() &&
        process.env.LIVEKIT_API_SECRET?.trim()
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
        sfuConfigured,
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

        const { roomId, uid, displayName, role } = req.body ?? {};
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

        const safeName =
          typeof displayName === 'string' && displayName.trim().length > 0
            ? displayName.trim().slice(0, 64)
            : uid;
        const safeRole = role === 'host' || role === 'guest' ? role : 'viewer';

        const openviduUrl = process.env.LIVEKIT_URL?.trim() || process.env.OPENVIDU_URL?.trim();
        const apiKey = process.env.LIVEKIT_API_KEY?.trim();
        const apiSecret = process.env.LIVEKIT_API_SECRET?.trim();

        if (openviduUrl && apiKey && apiSecret) {
          const token = createLiveKitJwt({
            apiKey,
            apiSecret,
            identity: uid,
            name: safeName,
            roomId,
            canPublish: safeRole === 'host' || safeRole === 'guest',
          });
          res.json({
            mode: 'openvidu',
            url: openviduUrl,
            token,
            role: safeRole,
          });
          return;
        }

        res.json({
          mode: 'local-preview',
          url: null,
          token: null,
          role: safeRole,
          message:
            'OpenVidu 3.x SFU credentials are not configured on the server; using local WebRTC camera/microphone preview with Firestore room synchronization.',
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
        const { createServer: createViteServer } = await import('vite');
        const vite = await createViteServer({
          server: { middlewareMode: true },
          appType: 'spa',
        });
        app.use(vite.middlewares);
      } else {
        const distDir = path.resolve(process.cwd(), 'dist');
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

    const broadcastDm = (event: object, uids: string[]) => {
      const data = `data: ${JSON.stringify(event)}\n\n`;
      for (const client of dmStreams) {
        if (uids.includes(client.uid)) client.res.write(data);
      }
    };

    const getConversationRow = async (sb: SupabaseClient, id: string) => {
      const { data, error } = await sb
        .from('conversations')
        .select('*')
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
        .select('*')
        .or(`user_one_id.eq.${uid},user_two_id.eq.${uid}`)
        .order('last_message_at', { ascending: false, nullsFirst: false });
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
        .select()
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
        let query = sb
          .from('messages')
          .select('*')
          .eq('conversation_id', req.params.id)
          .order('created_at', { ascending: true });
        const before = typeof req.query.before === 'string' ? req.query.before : '';
        if (before) query = query.lt('created_at', before);
        const limit = Number(req.query.limit);
        if (Number.isFinite(limit) && limit > 0) query = query.limit(Math.min(limit, 200));
        const { data, error } = await query;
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
            .select()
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
          .select()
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
      }

      app.listen(PORT, '0.0.0.0', () => {
        console.log(`AddaBuzz Live server listening on http://0.0.0.0:${PORT}`);
      });
    }

startServer().catch((err) => {
      console.error('Failed to start AddaBuzz Live server:', err);
      process.exit(1);
    });
