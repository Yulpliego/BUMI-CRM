#!/bin/sh
# Genera un certificado TLS autofirmado para desarrollo si no hay uno montado.
# Para producción, monta tu certificado real en /etc/nginx/certs/bumi.crt y bumi.key
# (por ejemplo con un bind mount o colocándolo en el volumen "certs").
set -e

CERT_DIR=/etc/nginx/certs

if [ ! -s "$CERT_DIR/bumi.crt" ] || [ ! -s "$CERT_DIR/bumi.key" ]; then
  mkdir -p "$CERT_DIR"
  echo "BUMI: no hay certificado TLS; generando uno autofirmado para desarrollo…"
  openssl req -x509 -newkey rsa:2048 -nodes -days 825 \
    -keyout "$CERT_DIR/bumi.key" -out "$CERT_DIR/bumi.crt" \
    -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1" 2>/dev/null
  chmod 600 "$CERT_DIR/bumi.key"
fi
