# The web game and its small server, for a hosting service. The Android project stays out.
FROM node:26-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY server ./server
COPY public ./public
CMD ["node", "server/server.js"]
