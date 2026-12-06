# syntax=docker/dockerfile:1
FROM node:22-alpine AS base
WORKDIR /app

# Dependencies are installed inside the image; the host needs no Node.js.
FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci && sha1sum package-lock.json > node_modules/.lock-hash

# Development: source is bind-mounted, Vite serves with hot reload.
FROM deps AS dev
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh
COPY . .
EXPOSE 5173
ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["npm", "run", "dev"]

# Production build: static files served by nginx, /api proxied to the backend.
FROM deps AS build
# Default language, baked into the static bundle (players can still switch in the game):
# docker build --build-arg VITE_GAME_LANGUAGE=pt-BR ...
ARG VITE_GAME_LANGUAGE=en
ENV VITE_GAME_LANGUAGE=$VITE_GAME_LANGUAGE
COPY . .
RUN npm run build

FROM nginx:1.29-alpine AS prod
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
