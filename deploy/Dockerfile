# The moosecodes.net web image: the built site in site/ (from the Blood project,
# copied in by scripts/sync-site.sh), served by Caddy as an unprivileged user.
# Nothing is compiled here. Built from the repo root by deploy/compose.production.yaml.
#
# REGISTRY is where the base image comes from: Docker Hub by default (the droplet),
# the same official image on the ECR Public mirror in CI (Docker Hub rate-limits
# GitHub's runners). Set it with MOOSECODES_REGISTRY.
ARG REGISTRY=docker.io/library
FROM ${REGISTRY}/caddy:2.10.2-alpine
# The image's caddy binary carries cap_net_bind_service (to bind :80). This container
# listens on 8080 and runs with no-new-privileges and every capability dropped, where
# the kernel refuses to exec a binary with file capabilities: remove it.
RUN setcap -r /usr/bin/caddy
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY site /srv
# Not part of the Blood build, so a sync never removes them.
COPY deploy/404.html deploy/robots.txt /srv/
# Last, so a new release name doesn't invalidate the cached layers above.
ARG RELEASE=dev
RUN printf '%s\n' "$RELEASE" > /srv/version.txt
# nobody:nogroup. The files stay root-owned and read-only to it.
USER 65534:65534
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/health || exit 1
