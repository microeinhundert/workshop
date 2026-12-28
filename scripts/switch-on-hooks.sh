#!/bin/sh
# Switches the repository's git hooks (.githooks/) on in this clone; the root `prepare` script runs it on every install.
#
# The setting, `core.hooksPath`, is shared by every worktree of the clone. The path is relative, so git reads it from
# the root of the checkout that commits: each worktree runs its own copy of the hooks, and one that has no .githooks/,
# since its branch is older, runs none and commits as before.
#
# Claude Code makes that path absolute when it creates a worktree, in the clone's configuration or in the worktree's own
# (anthropics/claude-code#27474, #88747), so an absolute path to the hooks of any checkout of this clone is set back.
#
# It changes nothing in CI, outside a git checkout, in a folder that is not the checkout's root, and where a person has
# hooks of their own: a hooks path they have set, or a hook in git's own folder, which a hooks path would switch off.
set -u

hooks=.githooks

keep() {
  echo "switch-on-hooks: $1, so the repository's own hooks stay off. To use them: git config core.hooksPath $hooks" >&2
  exit 0
}

# An install does not fail for this: another process may hold the configuration.
give_up() {
  echo "switch-on-hooks: the hooks could not be switched on; the next install tries again." >&2
  exit 0
}

# The git folder that every checkout of the clone around the working directory shares.
clone() {
  cd "$(git rev-parse --path-format=absolute --git-common-dir)" && pwd -P
}

# Whether a path is the absolute one of the hooks folder of a checkout of this clone, the main one or a worktree.
is_ours() (
  case "$1" in
    /*/"$hooks") ;;
    *) exit 1 ;;
  esac

  here="$(clone)" || exit 1
  cd "${1%/*}" 2> /dev/null || exit 1
  [ "$(git rev-parse --show-toplevel 2> /dev/null)" = "$(pwd -P)" ] && [ "$(clone)" = "$here" ]
)

[ -z "${CI:-}" ] || exit 0

# The folder's path within its checkout: empty at the root, and a failure outside a checkout or without git.
prefix="$(git rev-parse --show-prefix 2> /dev/null)" || exit 0
[ -z "$prefix" ] || exit 0

# A checkout's own configuration outranks the clone's, so what Claude Code wrote there goes before the clone's is read.
if [ "$(git config --type=bool --get extensions.worktreeConfig)" = true ] &&
  is_ours "$(git config --worktree --get core.hooksPath)"; then
  git config --worktree --unset-all core.hooksPath || give_up
fi

if current="$(git config --get core.hooksPath)"; then
  [ "$current" != "$hooks" ] || exit 0
  is_ours "$current" || keep "core.hooksPath is \"$current\" here"
else
  for hook in "$(git rev-parse --git-path hooks)"/*; do
    # git's own samples are no hooks.
    [ "$hook" = "${hook%.sample}" ] || continue
    if [ -f "$hook" ] && [ -x "$hook" ]; then
      keep "this clone has a hook of its own ($hook)"
    fi
  done
fi

git config core.hooksPath "$hooks" || give_up
