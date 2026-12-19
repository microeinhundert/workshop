#!/bin/sh
# Runs the bin of a kit the repository holds (`kit-from-source.sh <kit> <arguments>`) from its source: Node strips the
# types of `projects/<kit>/packages/<kit>/src/app/bin.ts`, and the export condition `microeinhundert-source` resolves
# every import of a kit by its name (a configuration's included) to the kit's sources too. The once-per-check commands
# (`settings:check`, `workspace:check`, `stop:check`) run so, since starting from source costs well under a second
# against the check itself, and then need no build: a missing, stale or half-written `dist/` no longer stops them.
# The hooks keep the bundle, which starts faster on every tool call.
if [ "$#" -lt 1 ]; then
  echo "Usage: sh scripts/kit-from-source.sh <kit> [arguments]" >&2
  exit 2
fi

kit=$1
shift
bin="$(dirname "$0")/../projects/$kit/packages/$kit/src/app/bin.ts"

if [ ! -f "$bin" ]; then
  echo "No kit $kit: $bin does not exist." >&2
  exit 2
fi

exec node --conditions=microeinhundert-source "$bin" "$@"
