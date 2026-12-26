#!/usr/bin/env bash
# scripts/cap.sh <seconds> <memory> <command…>
#
# Runs a command with a wall-clock limit and a hard memory limit, for example
#   scripts/cap.sh 120 2G bun scripts/v2-oracle.ts --no-gfm
# Over the time limit the command is stopped (exit 124); over the memory limit it is killed
# (exit 137). Use it for anything that runs parser code under development: benchmarks, fuzzing,
# profiles and one-off scripts.
set -u
if [ $# -lt 3 ]; then
  echo "usage: scripts/cap.sh <seconds> <memory, e.g. 2G> <command…>" >&2
  exit 2
fi
secs=$1
mem=$2
shift 2
if systemd-run --user --scope --quiet --collect true 2>/dev/null; then
  exec systemd-run --user --scope --quiet --collect -p MemoryMax="$mem" -p MemorySwapMax=0 \
    timeout --kill-after=5 "$secs" "$@"
fi
echo "scripts/cap.sh: cannot set a memory limit here (no user systemd); refusing to run uncapped" >&2
exit 3
