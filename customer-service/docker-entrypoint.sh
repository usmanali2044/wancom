#!/bin/sh
set -e
echo "Waiting for MySQL schema (customer)..."
npx prisma db push --skip-generate
exec node dist/src/main
