#!/usr/bin/env bash
# Makes a checkout of the apps/site/ subtree buildable on its own, as ChatGPT Sites builds it: copies every workspace
# package the Site depends on (@studio/*) into the checkout's vendor/, points the dependency at that copy and writes
# the package-lock.json that the workspace keeps in the repository root.
# Usage: scripts/prepare-sites-checkout.sh <checkout of the apps/site/ subtree>
set -euo pipefail

fail() {
  echo "error: $1" >&2
  exit 1
}

[ $# -eq 1 ] || fail "usage: $0 <checkout of the apps/site/ subtree>"
checkout=$(cd "$1" && pwd)
[ -f "$checkout/.openai/hosting.json" ] || fail "$checkout is not a checkout of the apps/site/ subtree (no .openai/hosting.json)"
repository=$(cd "$(dirname "$0")/.." && pwd)

# The workspace packages the Site depends on, as "<name> <directory>" lines.
workspace_dependencies() {
  (cd "$repository" && node --input-type=module -e '
    import { readFileSync } from "node:fs";
    const site = JSON.parse(readFileSync(process.argv[1], "utf8"));
    const names = Object.keys({ ...site.dependencies, ...site.devDependencies }).filter((name) => name.startsWith("@studio/"));
    for (const directory of readFileSync(0, "utf8").split("\n").filter(Boolean)) {
      const name = JSON.parse(readFileSync(`${directory}/package.json`, "utf8")).name;
      if (names.includes(name)) console.log(`${name} ${directory}`);
    }
  ' "$checkout/package.json" < <(ls -d packages/*/))
}

# Copies the tracked and untracked, not ignored files of a workspace package.
copy_package() {
  local source=$1 target=$2
  mkdir -p "$target"
  (cd "$source" && git ls-files -z --cached --others --exclude-standard | while IFS= read -r -d '' file; do
    [ -e "$file" ] && printf '%s\0' "$file"
  done | tar --null -T - -cf -) | (cd "$target" && tar -xf -)
}

while read -r name directory; do
  target="vendor/$(basename "$directory")"
  copy_package "$repository/$directory" "$checkout/$target"
  # A vendored package is only a dependency here: its own development dependencies are workspace-only.
  (cd "$checkout/$target" && npm pkg delete devDependencies scripts)
  (cd "$checkout" && npm pkg set "devDependencies.$name=file:$target")
  echo "Vendored $name from $directory into $target."
done < <(workspace_dependencies)

if grep -q '"@studio/[^"]*": "\*"' "$checkout/package.json"; then
  fail "a @studio/* dependency of the Site is not a package in packages/"
fi

(cd "$checkout" && npm install --package-lock-only --ignore-scripts --no-audit --no-fund)

echo "Prepared $checkout for publishing to ChatGPT Sites."
