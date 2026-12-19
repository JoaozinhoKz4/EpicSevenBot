# Imagem única para hospedagem (Render): o backend NestJS serve a API e o build do React na mesma porta.
# No docker-compose local continuam os dois serviços separados (server/Dockerfile + client/Dockerfile com nginx).
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY client/package.json client/
# Tipos compartilhados da API (shared/api.d.ts), usados no typecheck dos dois builds.
COPY shared/ shared/
RUN npm ci -w server -w client --include=dev --no-audit --no-fund
COPY server/ server/
COPY client/ client/
RUN npm run build -w server && npm run build -w client

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8777 DATA_DIR=/app/data
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci -w server --omit=dev --no-audit --no-fund
COPY --from=build /app/server/dist server/dist
# server/dist/main.js procura o build do React em ../../client/dist e o serve quando ele existe.
COPY --from=build /app/client/dist client/dist
RUN mkdir -p /app/data && chown -R node:node /app/data
USER node
EXPOSE 8777
# As migrations do banco rodam sozinhas na subida.
CMD ["node", "server/dist/main.js"]
