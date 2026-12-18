# Frontend (React/Vite) servido pelo nginx, que repassa /api para o backend.
# Build a partir da raiz do projeto: docker build -f client/Dockerfile .
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY client/package.json client/
# Tipos compartilhados da API (shared/api.d.ts), usados no typecheck do build.
COPY shared/ shared/
RUN npm ci -w client --include=dev --no-audit --no-fund
COPY client/ client/
RUN npm run build -w client

FROM nginx:1.27-alpine
COPY client/nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/client/dist /usr/share/nginx/html
ENV BACKEND_URL=http://backend:8777
EXPOSE 80
