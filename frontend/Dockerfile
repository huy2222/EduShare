FROM node:22.21.1-alpine@sha256:0340fa682d72068edf603c305bfbc10e23219fb0e40df58d9ea4d6f33a9798bf AS build
WORKDIR /build
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    test "$(npm --version)" = 10.9.4 && npm ci --no-fund --no-audit
COPY index.html vite.config.js ./
COPY src src
ARG VITE_GOOGLE_CLIENT_ID
RUN VITE_API_BASE_URL=/api npm run build

FROM nginx:1.30.9-alpine@sha256:83cc137be6094da4a311e2882a048eb15d463ff06250f4c05dd611d27468bdce
RUN apk upgrade --no-cache busybox busybox-binsh ssl_client
COPY nginx/nginx.conf /etc/nginx/nginx.conf
COPY nginx/http.conf /etc/nginx/edushare-scheme.conf
COPY --from=build /build/dist/ /srv/edushare/
USER nginx
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=5s --retries=4 \
  CMD wget -q -T 4 -O /dev/null http://127.0.0.1:8080/index.html || exit 1
ENTRYPOINT ["nginx", "-g", "daemon off;"]
