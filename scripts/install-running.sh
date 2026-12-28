#!/bin/sh
# Says whether an `npm ci` or `npm install` (`npm i`) runs on this machine, in any checkout: prints each one's process
# id and command and exits 0, or exits 1 when none runs. Two installs side by side get one killed for memory without a
# message, so an agent waits on this one before it installs. Usage: `sh scripts/install-running.sh`.
#
# npm names its own process after its command (`npm ci`, without the flags), so the pattern is anchored where a
# process's command starts: a shell or a hook whose command line only mentions an install, the caller's own among them,
# is not one. `[n]pm` keeps the search from matching itself.

# A process list that cannot be read is not the answer "none runs".
processes=$(ps -A -o pid= -o args=) || exit 2

printf '%s\n' "$processes" | grep -E '^ *[0-9]+ +[n]pm (ci|install|i)( |$)'
