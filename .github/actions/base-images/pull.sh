#!/usr/bin/env bash
# Puts each base image CI needs in the local Docker image store, named
# $MOOSECODES_REGISTRY/<image> (the name the Dockerfile and the deploy tests use),
# so nothing downstream pulls from a registry.
#
#   pull.sh caddy:2.10.2-alpine debian:stable-slim
#
# Each image comes from the first registry that serves it: the ECR Public mirror,
# Google's Docker Hub mirror, then Docker Hub. Each is tried 3 times with a
# backoff. ECR Public answers "Data limit exceeded" when GitHub's shared runner
# addresses have used their anonymous quota; Docker Hub rate-limits them too.
set -euo pipefail

: "${MOOSECODES_REGISTRY:?set MOOSECODES_REGISTRY to the name prefix the build uses}"
SOURCES="${BASE_IMAGE_SOURCES:-public.ecr.aws/docker/library mirror.gcr.io/library docker.io/library}"
TRIES="${BASE_IMAGE_TRIES:-3}"

pull_one() {
  local image="$1" want="$MOOSECODES_REGISTRY/$1" source attempt
  if docker image inspect "$want" >/dev/null 2>&1; then
    echo "$want: already here"
    return 0
  fi
  for source in $SOURCES; do
    for attempt in $(seq 1 "$TRIES"); do
      if docker pull --quiet "$source/$image" >/dev/null 2>&1; then
        [ "$source/$image" = "$want" ] || docker tag "$source/$image" "$want"
        echo "$want: from $source"
        return 0
      fi
      echo "  $source/$image: attempt $attempt failed" >&2
      [ "$attempt" -lt "$TRIES" ] && sleep $((attempt * 5))
    done
  done
  echo "::error::Couldn't pull $image from any of: $SOURCES"
  return 1
}

[ "$#" -gt 0 ] || { echo "usage: pull.sh IMAGE..." >&2; exit 2; }
for image in "$@"; do pull_one "$image"; done
