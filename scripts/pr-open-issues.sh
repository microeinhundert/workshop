#!/bin/sh
# Lists the issues a pull request names with a closing keyword (`Closes #<n>`, `Fixes #<n>`, `Resolves #<n>`, any
# case) that are still open, one `#<n> <title>` per line, and exits 1 when there is one. Run it after the pull request
# merged: GitHub may not act on every closing keyword of a long body (#2283 named 80 issues and GitHub closed 52 of
# them), and nothing says which it left. Usage: `sh scripts/pr-open-issues.sh <pull request number>`.
set -e

if [ $# -ne 1 ]; then
  echo "Usage: sh scripts/pr-open-issues.sh <pull request number>" >&2
  exit 2
fi

# The owner and the name of the repository, the last two segments of the remote's URL (a cloud session's remote is a
# proxy URL that ends in them too).
repository=repos/$(git remote get-url origin | sed -E 's#\.git$##; s#^.*[/:]([^/:]+/[^/]+)$#\1#')
numbers=$(gh api "$repository/pulls/$1" --jq '.body // ""' | grep -ioE '(close[sd]?|fix(e[sd])?|resolve[sd]?) #[0-9]+' | grep -oE '[0-9]+' | sort -un)

open=0
for number in $numbers; do
  line=$(gh api "$repository/issues/$number" --jq 'select(.state == "open") | "#\(.number) \(.title)"')
  if [ -n "$line" ]; then
    echo "$line"
    open=1
  fi
done

if [ "$open" -eq 1 ]; then
  echo "These issues are still open though pull request #$1 names them: close each that it finished, with a comment linking it." >&2
fi

exit "$open"
