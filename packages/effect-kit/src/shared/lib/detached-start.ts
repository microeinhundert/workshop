// @node-only: starts a process that outlives its starter, which only Node can.

import { unindent } from '#src/shared/lib/unindent.ts';

/**
 * A shell script that starts the command of its arguments in the background, prints its PID and ends at once. The
 * command is detached from the starter's standard streams and from hang-ups (`nohup`), and from the starter's process
 * group too, so it outlives the starter and whatever stops the starter's process group: where `setsid` is installed
 * (Linux), in a session of its own, elsewhere (macOS has no `setsid`) in a process group of its own, which the job
 * control of `set -m` gives every background job. Run it with a process that is itself not detached, since the spawner
 * stops the process group of a detached process once it ends, the command with it.
 */
export const DETACHED_START_SCRIPT = unindent`
  if command -v setsid >/dev/null 2>&1; then
    setsid nohup "$@" </dev/null >/dev/null 2>&1 &
  else
    set -m 2>/dev/null
    nohup "$@" </dev/null >/dev/null 2>&1 &
  fi
  echo "$!"
`;
