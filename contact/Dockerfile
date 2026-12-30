# The contact form's backend (server.py): Python's standard library, nothing else.
# Built by deploy/compose.production.yaml; REGISTRY as in deploy/Dockerfile.
ARG REGISTRY=docker.io/library
FROM ${REGISTRY}/python:3.13-alpine
COPY server.py /app/server.py
# nobody:nogroup; the code stays root-owned and read-only to it.
USER 65534:65534
ENV PYTHONDONTWRITEBYTECODE=1
EXPOSE 8090
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD python3 -I -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8090/health', timeout=2)" || exit 1
CMD ["python3", "-I", "-u", "/app/server.py"]
