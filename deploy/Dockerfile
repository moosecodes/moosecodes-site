# The moosecodes.net web image: the static Astro build, served by Caddy as an
# unprivileged user. Built from the repo root by deploy/compose.production.yaml.
#
# REGISTRY is where the base images come from: Docker Hub by default (the droplet),
# the same official images on the ECR Public mirror in CI (Docker Hub rate-limits
# GitHub's runners). Set it with MOOSECODES_REGISTRY.
ARG REGISTRY=docker.io/library
FROM ${REGISTRY}/node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
# The build needs only runtime dependencies (astro, sharp, fonts); tests run in CI.
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev --no-audit --no-fund
COPY astro.config.mjs tsconfig.json ./
COPY public ./public
COPY src ./src
RUN npm run build
# Last, so a new release name doesn't invalidate the cached build steps above.
ARG RELEASE=dev
RUN printf '%s\n' "$RELEASE" > dist/version.txt

FROM ${REGISTRY}/caddy:2.10.2-alpine
# The image's caddy binary carries cap_net_bind_service (to bind :80). This container
# listens on 8080 and runs with no-new-privileges and every capability dropped, where
# the kernel refuses to exec a binary with file capabilities: remove it.
RUN setcap -r /usr/bin/caddy
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
# nobody:nogroup. The files stay root-owned and read-only to it.
USER 65534:65534
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/health || exit 1
