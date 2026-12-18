# Backend (NestJS + TypeORM). Build a partir da raiz do projeto: docker build -f server/Dockerfile .
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY client/package.json client/
# Tipos compartilhados da API (shared/api.d.ts), usados no typecheck do build.
COPY shared/ shared/
RUN npm ci -w server --include=dev --no-audit --no-fund
COPY server/ server/
RUN npm run build -w server

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8777 DATA_DIR=/app/data
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci -w server --omit=dev --no-audit --no-fund
COPY --from=build /app/server/dist server/dist
RUN mkdir -p /app/data && chown -R node:node /app/data
USER node
EXPOSE 8777
HEALTHCHECK --interval=30s --timeout=5s --start-period=90s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8777/api/auth/me >/dev/null || exit 1
# As migrations do banco rodam sozinhas na subida.
CMD ["node", "server/dist/main.js"]
