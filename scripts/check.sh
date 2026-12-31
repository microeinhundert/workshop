#!/bin/sh
# The root `check` script: runs the `vp run` it is given with a third of the machine's logical processors, and lists the
# tasks that failed at the end. As many tasks run at once as each Vitest has workers. With more, the load of the check
# itself made tests time out; `VP_RUN_CONCURRENCY_LIMIT` and `VITEST_MAX_WORKERS` set another number for a run.
set -eu

third=$((($(getconf _NPROCESSORS_ONLN) + 2) / 3))

export VITEST_MAX_WORKERS="${VITEST_MAX_WORKERS:-$third}"
export VP_RUN_CONCURRENCY_LIMIT="${VP_RUN_CONCURRENCY_LIMIT:-$third}"

# The record of an earlier run goes first, or a run that ends before it writes its own would list that one's failures.
rm -f node_modules/.vite/task-cache/*/last-summary.json

if ! "$@"; then
  vp run --last-details | grep -F '✗ (exit code' || true
  exit 1
fi
