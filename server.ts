import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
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

    // ── Supabase auth bridge for DMs ──────────────────────────
    // Verifies the caller's Firebase ID token and mints a short-lived
    // Supabase JWT (sub = Firebase UID) so supabase-js setSession() gets
    // auth.uid() == Firebase UID inside the DM RLS policies.
    app.post('/api/supabase/session', async (req, res) => {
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

      const jwtSecret = process.env.SUPABASE_JWT_SECRET?.trim();
      if (!jwtSecret) {
        res.status(503).json({
          error: 'SUPABASE_JWT_SECRET is not configured on the server.',
        });
        return;
      }

      const nowSec = Math.floor(Date.now() / 1000);
      const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
      const payload = base64UrlEncode(
        JSON.stringify({
          sub: authUser.uid,
          email: authUser.email ?? undefined,
          role: 'authenticated',
          aud: 'authenticated',
          iat: nowSec,
          exp: nowSec + 3600,
        })
      );
      const signature = crypto
        .createHmac('sha256', jwtSecret)
        .update(`${header}.${payload}`)
        .digest();
      const accessToken = `${header}.${payload}.${base64UrlEncode(signature)}`;

      res.json({
        access_token: accessToken,
        refresh_token: accessToken,
        user: { id: authUser.uid, email: authUser.email ?? null },
      });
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
