# modboard-web: a SPA compilada do commit e a configuração do nginx.
# Contexto: a raiz de um "git archive" do commit (make release).
FROM node:24-alpine AS build
WORKDIR /app
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
RUN npm run build

FROM nginx:1.29-alpine
# O template recebe ${REAL_IP_HEADER} do ambiente na subida do container (envsubst da imagem oficial).
COPY docker/web/templates/ /etc/nginx/templates/
COPY docker/web/snippets/ /etc/nginx/snippets/
COPY --from=build /app/dist/ /srv/spa/
