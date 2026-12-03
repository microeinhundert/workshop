#!/bin/sh
# The root `lint:workflows` script: lints the GitHub Actions workflows with actionlint, as CI's "Workflows" job does.
#
# actionlint runs shellcheck on every `run:` script only when a `shellcheck` binary is on the PATH, and skips that check
# without a word otherwise; CI's `rhysd/actionlint` image ships shellcheck, so a local run without it passes a workflow
# CI then fails (#1166, #1167). This script refuses to run unless both are installed, naming what is missing.
missing=""
for tool in actionlint shellcheck; do
  command -v "$tool" >/dev/null 2>&1 || missing="$missing $tool"
done

if [ -n "$missing" ]; then
  echo "lint:workflows needs actionlint and shellcheck on the PATH, as CI's rhysd/actionlint image has them; missing:$missing." >&2
  echo "Install them (macOS: brew install actionlint shellcheck; Debian or Ubuntu: apt-get install shellcheck, and actionlint from https://github.com/rhysd/actionlint/releases), or run CI's image: docker run --rm -v \"\$PWD:/repo\" -w /repo rhysd/actionlint:1.7.12 -color" >&2
  exit 1
fi

exec actionlint -color -shellcheck "$(command -v shellcheck)" "$@"
