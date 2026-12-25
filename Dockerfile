# syntax=docker/dockerfile:1
# ============================================================
# AddaBuzz Live — API image (Express server.ts)
#
# One container serves BOTH:
#   • the built SPA (dist/)        — production static + SPA fallback
#   • the /api/* backend            — /api/dm/*, /api/health, media tokens…
#
# Deploy (Cloud Build / Cloud Run, no local Docker needed):
#   gcloud run deploy addabuzz-api --source . --region us-central1 …
#
# Runtime environment (set on the service, never baked into the image):
#   NODE_ENV=production, PORT (injected by Cloud Run),
#   APP_URL, FIREBASE_PROJECT_ID, FIREBASE_SERVICE_ACCOUNT_KEY,
#   SUPABASE_URL | VITE_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
#   SUPABASE_JWT_SECRET, AGORA_APP_ID, AGORA_APP_CERTIFICATE,
#   TURNIX_API_TOKEN | TURN_*
# ============================================================

# ---------- build stage ----------
FROM node:22-alpine AS build
WORKDIR /app

# Dependencies first so the layer is cached across source changes.
COPY package.json package-lock.json ./
RUN npm ci

# Only what the Vite build needs.
COPY index.html vite.config.ts tsconfig.json firebase-applet-config.json ./
COPY public ./public
COPY src ./src

RUN npm run build


# ---------- runtime stage ----------
FROM node:22-alpine AS runtime
WORKDIR /app

ENV NODE_ENV=production \
    PORT=8080

COPY package.json package-lock.json ./
# tsx (dev dependency) runs the TypeScript server, so dev deps stay installed.
RUN npm ci && npm cache clean --force

# The Express API is TypeScript and is executed directly, so src/ ships too.
COPY server.ts ./
COPY server ./server
COPY --from=build /app/dist ./dist
COPY --from=build /app/src ./src
COPY firebase-applet-config.json ./

EXPOSE 8080

# npm start → NODE_ENV=production tsx server.ts
CMD ["npm", "start"]
