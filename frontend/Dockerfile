# syntax=docker/dockerfile:1.7

FROM node:22-alpine AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

ARG VITE_FERREMICHAC_API_KEY
ARG VITE_PUBLIC_SITE_URL=https://www.ferremichac.com

ENV VITE_FERREMICHAC_API_KEY=${VITE_FERREMICHAC_API_KEY}
ENV VITE_PUBLIC_SITE_URL=${VITE_PUBLIC_SITE_URL}

RUN test -n "$VITE_FERREMICHAC_API_KEY" \
  || (echo "VITE_FERREMICHAC_API_KEY es obligatorio para compilar." && exit 1)

RUN test -s public/ferremichac-logo.png \
  || (echo "Falta public/ferremichac-logo.png; el logo oficial debe formar parte del build." && exit 1)

RUN npm run build

FROM nginx:1.27-alpine AS runtime

COPY docker/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html

ENV SUPABASE_UPSTREAM=http://host.docker.internal:54321

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --quiet --tries=1 --spider http://127.0.0.1:8080/healthz || exit 1
