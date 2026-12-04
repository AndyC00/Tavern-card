#!/usr/bin/env bash
set -eu

cd -- "$(dirname -- "$0")"
exec pnpm check
