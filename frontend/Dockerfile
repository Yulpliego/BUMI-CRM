FROM node:24-alpine AS build
WORKDIR /src
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

FROM nginx:stable-alpine
RUN apk add --no-cache openssl
COPY docker/nginx/default.conf /etc/nginx/templates/default.conf.template
COPY docker/nginx/entrypoint-certs.sh /docker-entrypoint.d/40-bumi-certs.sh
RUN chmod +x /docker-entrypoint.d/40-bumi-certs.sh
COPY --from=build /src/dist/crm/browser/ /usr/share/nginx/html/
