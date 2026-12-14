# syntax=docker/dockerfile:1

# ---------------------------------------------------------------------------
# Stage 1: Dependencies
# Install dependencies from the lockfile only, so this layer is cached and
# reproducible (npm ci instead of npm install).
# ---------------------------------------------------------------------------
FROM node:20-alpine AS deps
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

# ---------------------------------------------------------------------------
# Stage 2: Builder
# Build the Next.js application and emit the standalone server output.
# ---------------------------------------------------------------------------
FROM node:20-alpine AS builder
WORKDIR /app

# Reuse the dependency tree installed in the deps stage
COPY --from=deps /app/node_modules ./node_modules

# Copy application source (node_modules / .next / .git are excluded via
# .dockerignore, so the build context stays small).
COPY . .

# NEXT_PUBLIC_* values are inlined into the client bundle at build time.
ARG NEXT_PUBLIC_API_URL=http://localhost:5077
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL \
    NEXT_TELEMETRY_DISABLED=1

RUN npm run build

# ---------------------------------------------------------------------------
# Stage 3: Production runner
# Only the standalone server, static assets and public assets are copied.
# Full node_modules is intentionally NOT copied into this stage.
# ---------------------------------------------------------------------------
FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

# Run the server as an unprivileged user
RUN addgroup --system --gid 1001 nodejs \
    && adduser --system --uid 1001 nextjs

# .next/standalone already contains the traced runtime node_modules subset
COPY --chown=nextjs:nodejs --from=builder /app/public ./public
COPY --chown=nextjs:nodejs --from=builder /app/.next/standalone ./
COPY --chown=nextjs:nodejs --from=builder /app/.next/static ./.next/static

USER nextjs

EXPOSE 3000

CMD ["node", "server.js"]
