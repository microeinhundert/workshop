#!/bin/sh
# The root `stop:check` script: runs the harness configuration's stop checks over the commits since `origin/main`, as
# the Stop hook runs them at the end of a session. CI runs it on every pull request, so a change written where no hook
# runs is held to the same checks. It hands harness-kit a Stop payload for the checkout. The kit answers as a Stop hook
# answers Claude Code: a refusal exits 2 with its report on standard error, and a stop check that blocks prints
# `{"decision":"block","reason":…}` on standard output and exits 0, so this script reads that answer and fails with the
# reason on standard error. `MICROEINHUNDERT_SOURCE=true` has the kit's launcher run it from its source, so the check
# needs no build of it.
#
# The session id carries the commit, since a stop check blocks once for each state of its output in a session.
set -e

answer=$(printf '{"hook_event_name":"Stop","session_id":"stop-check-%s","cwd":"%s","transcript_path":"/dev/null","stop_hook_active":false,"permission_mode":"default"}' \
  "$(git rev-parse HEAD)" "$PWD" | MICROEINHUNDERT_SOURCE=true node "$(dirname "$0")/../projects/harness-kit/packages/harness-kit/bin/harness-kit.mjs" hook Stop)

# The answer is empty, or one JSON object: a block fails with its reason, and a system message is shown either way.
# shellcheck disable=SC2016 # the module is JavaScript, whose template literal the shell must not expand.
printf '%s' "$answer" | node --input-type=module -e '
const text = (await new Response(process.stdin).text()).trim();
const answer = text === "" ? {} : JSON.parse(text);
if (answer.systemMessage) console.error(answer.systemMessage);
if (answer.decision === "block") {
  console.error(`A stop check blocks:\n\n${answer.reason}`);
  process.exit(1);
}
'
