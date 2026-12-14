# Backend (API Node/Express). Build a partir da raiz do projeto: docker build -f server/Dockerfile .
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8777 DATA_DIR=/app/data
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci -w server --omit=dev --no-audit --no-fund
COPY server/ server/
RUN mkdir -p /app/data && chown -R node:node /app/data
USER node
EXPOSE 8777
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8777/api/auth/me >/dev/null || exit 1
CMD ["node", "server/src/index.js"]
