#!/usr/bin/env bash
# Makes a checkout of the apps/site/ subtree buildable on its own, as ChatGPT Sites builds it: copies every workspace
# package the Site depends on (@studio/*), directly or through another vendored package's dependencies, into the
# checkout's vendor/, points each dependency at that copy and writes the package-lock.json that the workspace keeps in
# the repository root.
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

# The workspace packages the Site needs, as "<name> <directory> <section>" lines: the Site's own @studio/* dependencies
# with the package.json section that lists them, then the @studio/* runtime dependencies those packages bring along
# with the section "indirect". A vendored package keeps only its runtime dependencies, so only those are followed.
workspace_dependencies() {
  (cd "$repository" && node --input-type=module -e '
    import { readFileSync } from "node:fs";
    const manifest = (path) => JSON.parse(readFileSync(path, "utf8"));
    const studio = (dependencies = {}) => Object.keys(dependencies).filter((name) => name.startsWith("@studio/"));
    const directories = new Map();
    for (const directory of readFileSync(0, "utf8").split("\n").filter(Boolean)) {
      directories.set(manifest(`${directory}/package.json`).name, directory.replace(/\/$/, ""));
    }
    const site = manifest(process.argv[1]);
    const queue = [
      ...studio(site.dependencies).map((name) => [name, "dependencies"]),
      ...studio(site.devDependencies).map((name) => [name, "devDependencies"]),
    ];
    const seen = new Set();
    while (queue.length > 0) {
      const [name, section] = queue.shift();
      if (seen.has(name) || !directories.has(name)) continue;
      seen.add(name);
      const directory = directories.get(name);
      console.log(`${name} ${directory} ${section}`);
      for (const dependency of studio(manifest(`${directory}/package.json`).dependencies)) queue.push([dependency, "indirect"]);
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

# The vendor/ folder of a workspace package, named after its directory in packages/, looked up in the dependency list.
vendor_folder() {
  local name=$1
  awk -v name="$name" '$1 == name { n = split($2, parts, "/"); print parts[n] }' <<<"$dependencies"
}

# Points a vendored package's own @studio/* runtime dependencies at their copies beside it in vendor/.
link_vendored_dependencies() {
  local target=$1 dependency folder
  for dependency in $(cd "$target" && node -e 'console.log(Object.keys(require("./package.json").dependencies ?? {}).filter((name) => name.startsWith("@studio/")).join(" "))'); do
    folder=$(vendor_folder "$dependency")
    # A dependency that is no package in packages/ keeps its version, which the check below rejects.
    [ -n "$folder" ] || continue
    (cd "$target" && npm pkg set "dependencies.$dependency=file:../$folder")
  done
}

dependencies=$(workspace_dependencies)

while read -r name directory section; do
  target="vendor/$(vendor_folder "$name")"
  copy_package "$repository/$directory" "$checkout/$target"
  # A vendored package is only a dependency here: its own development dependencies are workspace-only.
  (cd "$checkout/$target" && npm pkg delete devDependencies scripts)
  link_vendored_dependencies "$checkout/$target"
  if [ "$section" != indirect ]; then
    (cd "$checkout" && npm pkg set "$section.$name=file:$target")
  fi
  echo "Vendored $name from $directory into $target."
done <<<"$dependencies"

if grep -q '"@studio/[^"]*": "\*"' "$checkout/package.json" "$checkout"/vendor/*/package.json; then
  fail "a @studio/* dependency of the Site or of a vendored package is not a package in packages/"
fi

(cd "$checkout" && npm install --package-lock-only --ignore-scripts --no-audit --no-fund)

echo "Prepared $checkout for publishing to ChatGPT Sites."
