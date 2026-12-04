#!/bin/sh
# The root `lint:workflows` script: lints the GitHub workflows as CI's Workflows job does, with actionlint, which also
# runs shellcheck on every `run:` script. actionlint skips shellcheck without a word when no `shellcheck` is on the PATH,
# so a run without it passes a script CI then fails (#1167): this one refuses to run without it.
#
# With a running Docker, it runs the actionlint image CI's job uses (read from ci.yml, so the two never drift), which
# ships shellcheck. Without one, it runs `actionlint` and `shellcheck` from the PATH.
set -eu

image="$(sed -n 's|.*uses: docker://\(rhysd/actionlint:[^ ]*\).*|\1|p' .github/workflows/ci.yml)"

if docker info > /dev/null 2>&1; then
  exec docker run --rm --volume "$PWD:/repo" --workdir /repo "$image" -color
fi

if ! command -v actionlint > /dev/null 2>&1; then
  echo "lint:workflows: actionlint is not installed. Start Docker, or install actionlint ${image#*:} (the version CI runs)" >&2
  echo "and shellcheck, for example with pip install actionlint-py shellcheck-py, then run it again." >&2
  exit 1
fi

if ! command -v shellcheck > /dev/null 2>&1; then
  echo "lint:workflows: shellcheck is not installed, and actionlint would skip the run: scripts CI checks with it." >&2
  echo "Install it (pip install shellcheck-py, or your package manager's shellcheck), then run it again." >&2
  exit 1
fi

exec actionlint -color
