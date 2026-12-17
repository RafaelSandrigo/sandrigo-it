# modboard-api. Contexto: a raiz de um "git archive" do commit (make release).
FROM node:24-alpine AS build
WORKDIR /app
COPY api/package.json api/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY api/ ./
RUN npm run build

FROM node:24-alpine AS prod
ENV NODE_ENV=production
WORKDIR /app
COPY api/package.json api/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY --from=build /app/dist/ ./dist/
COPY api/drizzle/ ./drizzle/
# O volume de uploads herda dono e permissões deste diretório na primeira montagem.
RUN mkdir -p /var/modboard/uploads && chown node:node /var/modboard/uploads
USER node
EXPOSE 3000
CMD ["node", "dist/server.js"]
