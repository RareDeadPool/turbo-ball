# Stage 1: build Vite frontend bundle + copy public assets into dist/
FROM node:22-slim AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html vite.config.js ./
COPY styles ./styles
COPY src ./src
COPY public ./public
COPY server ./server
RUN npm run build

# Stage 2: lean production runtime (serves dist/ + /ws + /health on one port)
FROM node:22-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8787
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server ./server
# server/SimMatch.js imports shared pure-JS physics/AI/controller modules from src/
COPY --from=builder /app/src ./src

EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8787) + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server/index.js"]
