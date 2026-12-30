#!/bin/sh
# Says in Markdown which docs sites the last `turbo run test:every-page --summarize` checked, which it left out and why:
# CI's Every page job writes it into the summary of its run. It reads the newest run summary of `.turbo/runs/`, whose
# `cache.status` of a task is `HIT` where Turborepo held a pass of the same built pages and the same checks.
set -eu

# shellcheck disable=SC2012 # Turborepo names the files itself, by letters and digits alone.
summary="$(ls -t .turbo/runs/*.json 2> /dev/null | head -n 1)"

if [ -z "$summary" ]; then
  echo "every-page-report: .turbo/runs/ holds no run summary: run turbo with --summarize first." >&2
  exit 1
fi

echo '| Docs site | Every page in a browser |'
echo '| --- | --- |'
jq --raw-output '
  .tasks[]
  | select(.task == "test:every-page")
  | "| \(.directory) | " + (
      if .cache.status == "HIT" then "Left out: its built pages are the same as when they last passed"
      elif .execution.exitCode == 0 then "Checked: passed"
      elif .execution.exitCode then "Checked: **failed**, so the next run checks it again"
      else "**Not checked**: its build failed, or the run ended before it" end
    ) + " |"
' "$summary"
