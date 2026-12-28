#!/bin/sh
# The root `check:agent` script: runs the root `npm run check` for an agent, whose tool calls end after 10 minutes while
# the check can run longer (#1853, #2278).
#
#   npm run -s check:agent            starts the check in the background and returns at once, printing its log's path
#   npm run -s check:agent -- wait    waits for it, then prints the verdict and exits with the check's own status
#
# `wait` gives up with exit 124 while the check still runs: run it again. It gives up after the seconds named after it
# (`npm run -s check:agent -- wait 150`), else those of CHECK_AGENT_WAIT, else 570 (inside one 600000 ms tool call). A
# start while a check of the same checkout runs refuses and names its log. The files live outside the repository, under
# CHECK_AGENT_DIR (TMPDIR or /tmp by default), in a folder per checkout, so a worktree's check and the main checkout's
# never meet.
#
# While the check runs, the load of the machine is noted every ten seconds. A check that failed at time limits says so,
# with the load and each test (`packages/repository-checks/src/app/failed-check.ts`), and still exits as failed.
set -eu

root="$(git rev-parse --show-toplevel)"
key="$(printf '%s' "$root" | cksum | cut -d ' ' -f 1)"
folder="${CHECK_AGENT_DIR:-${TMPDIR:-/tmp}}/root-check-$key"
log="$folder/check.log"
pid_file="$folder/check.pid"
status_file="$folder/check.status"
load_file="$folder/check.load"

is_running() {
  [ -f "$pid_file" ] && [ ! -f "$status_file" ] && kill -0 "$(cat "$pid_file")" 2> /dev/null
}

start() {
  if is_running; then
    echo "check:agent: a check of $root already runs (pid $(cat "$pid_file")); its log is $log." >&2
    echo "Wait for it with: npm run -s check:agent -- wait" >&2
    exit 1
  fi

  mkdir -p "$folder"
  rm -f "$log" "$pid_file" "$status_file" "$load_file"
  # The check runs in a session of its own, so the end of the tool call that started it does not end it. The status is
  # written to a temporary file and moved, so `wait` never reads half of it.
  detach=''
  if command -v setsid > /dev/null 2>&1; then
    detach='setsid'
  fi
  cd "$root"
  # The notes on the load end with the check, and with the shell that runs it (`$$` is its id in the loop too) where that
  # is killed.
  # shellcheck disable=SC2016 # the single-quoted script is expanded by the inner shell, which receives the paths as $1 to $3.
  $detach nohup sh -c '
    while kill -0 $$ 2> /dev/null; do LC_ALL=C uptime; sleep 10; done > "$3" &
    notes=$!
    npm run check > "$1" 2>&1
    echo $? > "$2.tmp"
    kill "$notes"
    mv "$2.tmp" "$2"
  ' check-agent "$log" "$status_file" "$load_file" > /dev/null 2>&1 &
  echo $! > "$pid_file"
  echo "check:agent: the root check runs in the background (pid $!); its log is $log."
  echo "Wait for its verdict with: npm run -s check:agent -- wait"
}

verdict() {
  status="$(cat "$status_file")"
  if [ "$status" = 0 ]; then
    grep -E '^ *(Tasks|Cached|Time|Failed): ' "$log" || true
    tail -n 3 "$log"
    echo "check:agent: the root check passed. Log: $log"
  else
    # `npm run check` prints the logs of failing tasks only, then Turbo's summary and the boundaries result, so the end of
    # the log is the verdict.
    tail -n 80 "$log"
    # The report is an addition: where it cannot be made, its error is shown and the verdict stands.
    (cd "$root" && node packages/repository-checks/src/app/failed-check.ts "$(getconf _NPROCESSORS_ONLN)" "$log" "$load_file") || true
    echo "check:agent: the root check failed with exit $status. The whole log: $log"
  fi
  exit "$status"
}

wait_for_check() {
  if [ -n "$1" ]; then
    limit="$1"
    origin="wait's argument"
  else
    limit="${CHECK_AGENT_WAIT:-570}"
    origin='CHECK_AGENT_WAIT'
  fi
  case "$limit" in
    *[!0-9]*)
      echo "check:agent: $origin '$limit' is not a whole number of seconds." >&2
      echo "Name the limit with: npm run -s check:agent -- wait [seconds]" >&2
      exit 2
      ;;
  esac

  if [ ! -f "$pid_file" ]; then
    echo "check:agent: no check of $root was started. Start one with: npm run -s check:agent" >&2
    exit 2
  fi

  # The limit is looked at last in a round, so a check that has finished gets its verdict whatever the limit.
  waited=0
  while :; do
    if [ -f "$status_file" ]; then
      verdict
    fi
    if ! kill -0 "$(cat "$pid_file")" 2> /dev/null; then
      # The check may have written its status and ended since the test above.
      if [ -f "$status_file" ]; then
        verdict
      fi
      echo "check:agent: the check (pid $(cat "$pid_file")) ended without a status, so it was killed. Its log: $log" >&2
      tail -n 20 "$log" >&2
      exit 1
    fi
    if [ "$waited" -ge "$limit" ]; then
      break
    fi
    sleep 2
    waited=$((waited + 2))
  done

  echo "check:agent: the check still runs after ${limit}s; run the same command again to keep waiting. Log: $log"
  exit 124
}

case "${1:-start}" in
  start) start ;;
  wait) wait_for_check "${2:-}" ;;
  *)
    echo "check:agent: unknown command '$1'. Use: npm run -s check:agent [-- start|wait [seconds]]" >&2
    exit 2
    ;;
esac
