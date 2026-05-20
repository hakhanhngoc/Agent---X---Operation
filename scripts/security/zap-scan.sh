#!/usr/bin/env bash
#
# OWASP ZAP baseline scan cho Agent-X Operation.
#
# Yêu cầu:
#   - Docker đã chạy
#   - BE chạy trên TARGET (default http://host.docker.internal:8080)
#   - User test có credential ở $ZAP_USERNAME / $ZAP_PASSWORD
#
# Usage:
#   ./zap-scan.sh                 # baseline scan (passive, an toàn cho prod)
#   ./zap-scan.sh full            # full scan (active — chỉ chạy ở dev/staging)
#   ./zap-scan.sh api             # API scan dùng OpenAPI spec
#
# Output: zap-report.html + zap-report.json trong cwd.

set -euo pipefail

TARGET="${TARGET:-http://host.docker.internal:8080}"
MODE="${1:-baseline}"
OPENAPI_URL="${OPENAPI_URL:-${TARGET}/api/docs}"
REPORT_DIR="${REPORT_DIR:-$(pwd)}"

echo "→ Target: $TARGET"
echo "→ Mode:   $MODE"
echo "→ Report: $REPORT_DIR"

mkdir -p "$REPORT_DIR"

case "$MODE" in
    baseline)
        # Passive scan — không gửi attack payload, an toàn cho prod
        docker run --rm \
            -v "$REPORT_DIR:/zap/wrk/:rw" \
            -t softwaresecurityproject/zap-stable \
            zap-baseline.py \
                -t "$TARGET" \
                -r zap-baseline-report.html \
                -J zap-baseline-report.json \
                -I  # ignore warnings as failures
        ;;

    full)
        echo "⚠ Full scan gửi attack payload — không chạy ở prod!"
        read -p "Confirm dev/staging only [y/N] " yn
        [[ "$yn" =~ ^[Yy]$ ]] || exit 1

        docker run --rm \
            -v "$REPORT_DIR:/zap/wrk/:rw" \
            -t softwaresecurityproject/zap-stable \
            zap-full-scan.py \
                -t "$TARGET" \
                -r zap-full-report.html \
                -J zap-full-report.json \
                -I
        ;;

    api)
        # API scan với OpenAPI spec — focus vào API endpoints
        docker run --rm \
            -v "$REPORT_DIR:/zap/wrk/:rw" \
            -t softwaresecurityproject/zap-stable \
            zap-api-scan.py \
                -t "$OPENAPI_URL" \
                -f openapi \
                -r zap-api-report.html \
                -J zap-api-report.json \
                -I
        ;;

    *)
        echo "Unknown mode: $MODE (use: baseline | full | api)" >&2
        exit 1
        ;;
esac

echo "✔ Done. Report: $REPORT_DIR/zap-${MODE}-report.html"
