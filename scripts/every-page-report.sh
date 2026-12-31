#!/bin/sh
# Says in Markdown which docs sites the last `vp run -r test:every-page` checked, which it left out and why: CI's Every
# page job writes it into the summary of its run. It reads the runner's record of its last run, in which a script has the
# result `CacheHit` where the cache held a pass of the same built pages and the same checks. The record leaves out what
# never started, so the sites come from the folders that have the script.
set -eu

# One folder per version of the cache's format, of which the newest is the one in use.
# shellcheck disable=SC2012 # The runner names the folders itself, by letters and digits alone.
summary="$(ls -t node_modules/.vite/task-cache/*/last-summary.json 2> /dev/null | head -n 1)"

if [ -z "$summary" ]; then
  echo "every-page-report: node_modules/.vite/task-cache/ holds no record of a run: run vp run -r test:every-page first." >&2
  exit 1
fi

echo '| Docs site | Every page in a browser |'
echo '| --- | --- |'

for config in projects/*/apps/docs/every-page.config.ts; do
  jq --raw-output --arg site "$(dirname "$config")" '
    [.tasks[] | select(.task_name == "test:every-page" and .cwd == $site) | .result][0]
    | "| \($site) | " + (
        if . == null then "**Not checked**: its build failed, or the run ended before it"
        elif .CacheHit then "Left out: its built pages are the same as when they last passed"
        elif .Spawned.outcome.Success then "Checked: passed"
        else "Checked: **failed**, so the next run checks it again" end
      ) + " |"
  ' "$summary"
done
