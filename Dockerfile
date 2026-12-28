# The battle server and web game, for a hosting service. The Android project stays out.
FROM node:26-slim
WORKDIR /app
ENV NODE_ENV=production
# Accounts live here. Attach permanent storage at /data, or they are lost at every restart.
ENV ARENA_DATA_DIR=/data
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY server ./server
COPY public ./public
CMD ["node", "server/server.js"]
