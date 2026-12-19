#!/bin/sh
# The root `stop:check` script: runs the harness configuration's stop checks over the commits since `origin/main`, as
# the Stop hook runs them at the end of a session. CI runs it on every pull request, so a change written where no hook
# runs is held to the same checks. It hands harness-kit a Stop payload for the checkout; the kit exits 2 with the
# failing check's report on standard error, or 0. `MICROEINHUNDERT_SOURCE=true` has the kit's launcher run it from its
# source, so the check needs no build of it.
#
# The session id carries the commit, since a stop check blocks once for each state of its output in a session.
printf '{"hook_event_name":"Stop","session_id":"stop-check-%s","cwd":"%s","transcript_path":"/dev/null","stop_hook_active":false,"permission_mode":"default"}' \
  "$(git rev-parse HEAD)" "$PWD" | MICROEINHUNDERT_SOURCE=true exec node "$(dirname "$0")/../projects/harness-kit/packages/harness-kit/bin/harness-kit.mjs" hook Stop
