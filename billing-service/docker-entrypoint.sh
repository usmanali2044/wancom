#!/bin/sh
set -e
echo "Waiting for MySQL schema (billing)..."
npx prisma db push --skip-generate
exec node src/server.js
