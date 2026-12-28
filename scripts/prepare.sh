#!/bin/sh
# The root `prepare` script: npm runs it after every install. It switches the repository's git hooks on
# (scripts/switch-on-hooks.sh) and builds @microeinhundert/harness-kit, whose bundled bin (dist/) the repository's Claude
# Code hooks run.
#
# npm also runs `prepare` for installs that leave node_modules as it was: `npm install --package-lock-only`, which
# writes only the lockfile, and `--dry-run`, which writes nothing. A build there checks nothing the install changed,
# and it fails whenever the kit's build is broken (as mid-merge) though the lockfile is fine, so those installs skip it.
# npm marks them with these two variables.
if [ "$npm_config_package_lock_only" = true ] || [ "$npm_config_dry_run" = true ]; then
  exit 0
fi

sh scripts/switch-on-hooks.sh

exec turbo run build --filter=@microeinhundert/harness-kit --output-logs=errors-only --ui=stream
