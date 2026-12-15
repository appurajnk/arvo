#!/bin/sh
set -e
echo "[arvo] Applying database migrations..."
prisma migrate deploy --schema ./prisma/schema.prisma
echo "[arvo] Starting server..."
exec node server.js
