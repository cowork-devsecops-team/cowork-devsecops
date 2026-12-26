# --- Étape 1 : build ---
FROM node:22-alpine@sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400 AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --ignore-scripts
# [SÉCURITÉ : addon natif] Compile le seul module natif requis, puis retire la toolchain du stage.
RUN apk add --no-cache --virtual .native-build-deps python3 make g++ \
    && npm_config_build_from_source=true npm rebuild better-sqlite3 \
    && apk del .native-build-deps
COPY . .
RUN npm run build && npm prune --omit=dev --ignore-scripts

# --- Étape 2 : image d'exécution minimale ---
FROM node:22-alpine@sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400

# Mettre a jour les paquets Alpine vulnerables
# et retirer npm/Corepack inutiles a l'execution
RUN apk upgrade --no-cache busybox busybox-binsh ssl_client \
    && rm -rf /usr/local/lib/node_modules/npm \
              /usr/local/lib/node_modules/corepack \
    && rm -f /usr/local/bin/npm \
             /usr/local/bin/npx \
             /usr/local/bin/corepack

ENV NODE_ENV=production
WORKDIR /app
# [SÉCURITÉ : persistance] Le volume SQLite est inscriptible malgré la racine de conteneur en lecture seule.
RUN mkdir -p /data && chown node:node /data
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/package.json ./package.json
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --retries=5 \
  CMD wget -qO- http://127.0.0.1:3000/health || exit 1
CMD ["node", "dist/server.js"]
