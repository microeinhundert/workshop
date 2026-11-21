#!/usr/bin/env bash
# Validates the plugin deliverable (this package): parseable manifests, matching versions and names, a bound app, and well-formed skills.
set -euo pipefail

cd "$(dirname "$0")/.."

fail() {
  echo "::error::$1"
  exit 1
}

while IFS= read -r file; do
  jq empty "$file" || fail "$file is not valid JSON"
done < <(find . -name '*.json' -not -path '*/node_modules/*')

root_version=$(jq -r '.version' plugin.json)
codex_version=$(jq -r '.version' .codex-plugin/plugin.json)
[ "$root_version" = "$codex_version" ] || fail "plugin.json ($root_version) and .codex-plugin/plugin.json ($codex_version) disagree on the version"

root_name=$(jq -r '.name' plugin.json)
codex_name=$(jq -r '.name' .codex-plugin/plugin.json)
[ "$root_name" = "$codex_name" ] || fail "plugin.json ($root_name) and .codex-plugin/plugin.json ($codex_name) disagree on the name"

app_id=$(jq -r --arg name "$root_name" '.apps[$name].id // empty' .app.json)
[ -n "$app_id" ] || fail ".app.json binds no app for the plugin name $root_name"

for skill in skills/*/; do
  name=$(basename "$skill")
  [ -f "$skill/SKILL.md" ] || fail "$skill has no SKILL.md"
  grep -qx "name: $name" "$skill/SKILL.md" || fail "$skill/SKILL.md must declare 'name: $name' in its frontmatter"
  grep -q '^description:' "$skill/SKILL.md" || fail "$skill/SKILL.md declares no description"
done

echo "plugin $root_name $root_version is valid (app $app_id)"
