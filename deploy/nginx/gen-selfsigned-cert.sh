#!/usr/bin/env bash
# Sinh self-signed cert cho pilot IP-based access (CLAUDE.md: chưa có domain).
# Cert hết hạn 1 năm — replace bằng cert thật khi mua domain.

set -euo pipefail

CERT_DIR="${CERT_DIR:-./deploy/nginx/certs}"
IP="${SERVER_IP:-10.0.0.10}"
CN="${SERVER_CN:-agentx.local}"

mkdir -p "${CERT_DIR}"

openssl req -x509 -nodes -newkey rsa:4096 -days 365 \
    -keyout "${CERT_DIR}/server.key" \
    -out    "${CERT_DIR}/server.crt" \
    -subj   "/C=VN/O=FPT/CN=${CN}" \
    -addext "subjectAltName=DNS:${CN},IP:${IP},IP:127.0.0.1"

chmod 600 "${CERT_DIR}/server.key"
echo "Cert ready: ${CERT_DIR}/server.crt (SAN: DNS:${CN},IP:${IP})"
echo "Trên client (Windows) import server.crt vào Trusted Root CA để bỏ cảnh báo trình duyệt."
