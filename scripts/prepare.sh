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

# A tool looks for a package in the node_modules/ of its workspace first. npm makes that folder only for a workspace
# with packages of its own, and a tool may make it later for a cache, which `vp run` would count as a change to
# every task that looked. So each workspace has one from the start.
for manifest in apps/*/package.json packages/*/package.json projects/*/apps/*/package.json projects/*/packages/*/package.json; do
  if [ -f "$manifest" ]; then
    mkdir -p "${manifest%/package.json}/node_modules"
  fi
done

# Not cached: CI saves node_modules/ right after the install, and the cache of `vp run` lies in it.
exec vp run --no-cache @microeinhundert/harness-kit#build
