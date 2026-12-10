#!/bin/sh
# Play the onboarding locally as a brand-new player: sh tools/test-onboarding.sh
# Put the local storage back afterwards:         sh tools/test-onboarding.sh restore
# See tools/test-onboarding.py for what is changed. Close the preview first.
cd "$(dirname "$0")/.." || exit 1
if lsof -nP -iTCP:8000 -sTCP:LISTEN >/dev/null 2>&1; then
  echo "A local preview is running (port 8000). Close it, then run this again."; exit 1
fi
if [ "${1:-new}" = "restore" ]; then
  python3 tools/test-onboarding.py restore; exit $?
fi
python3 tools/test-onboarding.py new || exit 1
exec npm run start
