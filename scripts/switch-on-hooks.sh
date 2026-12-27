#!/bin/sh
# Switches the repository's git hooks (.githooks/) on in this clone; the root `prepare` script runs it on every install.
#
# The setting, `core.hooksPath`, is shared by every worktree of the clone. The path is relative, so git reads it from
# the root of the checkout that commits: each worktree runs its own copy of the hooks, and one that has no .githooks/,
# since its branch is older, runs none and commits as before.
#
# It changes nothing in CI, outside a git checkout, in a folder that is not the checkout's root, and where a person has
# hooks of their own: a hooks path they have set, or a hook in git's own folder, which a hooks path would switch off.
set -u

hooks=.githooks

keep() {
  echo "switch-on-hooks: $1, so the repository's own hooks stay off. To use them: git config core.hooksPath $hooks" >&2
  exit 0
}

[ -z "${CI:-}" ] || exit 0

# The folder's path within its checkout: empty at the root, and a failure outside a checkout or without git.
prefix="$(git rev-parse --show-prefix 2> /dev/null)" || exit 0
[ -z "$prefix" ] || exit 0

if current="$(git config --get core.hooksPath)"; then
  [ "$current" = "$hooks" ] || keep "core.hooksPath is \"$current\" here"
  exit 0
fi

for hook in "$(git rev-parse --git-path hooks)"/*; do
  # git's own samples are no hooks.
  [ "$hook" = "${hook%.sample}" ] || continue
  if [ -f "$hook" ] && [ -x "$hook" ]; then
    keep "this clone has a hook of its own ($hook)"
  fi
done

# An install does not fail for this: another process may hold the configuration.
git config core.hooksPath "$hooks" || echo "switch-on-hooks: the hooks could not be switched on; the next install tries again." >&2
