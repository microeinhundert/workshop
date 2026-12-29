# A dependency update alone releases nothing

- Status: accepted
- Date: 2026-12-28
- Issue: #3381

## Context

The pull request check asks a changeset for every change to a target's feeding workspaces. A pull request of Dependabot raises versions in the manifests and workflows of released packages and carries no changeset, so each one failed the check until a person wrote one, most often an empty one. The updates that need no work were the ones that waited for a person.

## Decision

`release-kit check` lets a **dependency update** pass without a changeset, and the update ships with the package's next release. An urgent security fix is released at once by a changeset written by hand.

The check judges what changed, never who changed it: neither the author nor the branch is read. The rule is a list of what may change, and everything else in the same file needs a changeset as before.

- **A manifest** of a workspace may raise versions in `dependencies`, `devDependencies` and `optionalDependencies`, of dependencies that stay in their field. With those raises taken back, the manifest must be the old one, the order of its keys included.
- **A raise** keeps the way the range is written (its operators, its alternatives and how many parts each version has), lowers no version in it and raises at least one. A release does not become a prerelease, which is a choice of its own. An alias (`npm:<package>@<range>`) may raise its range and keeps its package. A dist-tag, a URL, a folder and a `workspace:` range say where a package comes from, so a change of one is no raise.
- **A workflow** may raise the refs of the actions and called workflows it already uses, with the version in the comment beside them. The check compares its lines, which hold the comments, and the document they parse to, which tells an action from a script that only looks like one.
  - A tag raises the version it names, written with as many parts, since `v4` follows the newest 4 and `v4.1.0` may be a step back.
  - A commit names no version, so the comment beside it tells: it raises the version it names, or stays the same where it names no whole version (none, or `# v5`), since the file then does not say which commit is newer. A tag that becomes a commit, a commit that becomes a tag, a short commit and a branch are no raises, nor is a tag or a comment that holds more than the version (`lint-v1.2.0`, `# tag=v4.1.1`).
- **Which files are workflows** is told by their content (`on` and `jobs` in a `.yml` or `.yaml` file), not by their folder, since a package may ship one.
- A file that is added, deleted or renamed, or cannot be read or parsed before or after, needs a changeset.

The plan's notice of changes since the last release still names dependency updates, so nobody has to remember what waits.

## Considered options

- **Exempting Dependabot** by author or branch. Rejected: a person's update would be judged otherwise than the same update by Dependabot, and anything else pushed to its branch would pass unseen.
- **A list of what must not change.** Rejected: whatever the list forgets passes.
- **A workflow that writes a changeset on Dependabot's pull requests.** Rejected: each update would release every package it touches, and it needs a token that can push to the branch.
- **Counting `peerDependencies`.** Rejected: their ranges ask something of whoever installs the package. Raising one can break an install, so it needs its own bump and changelog entry.
- **Letting a lowered version pass.** Rejected: a step back is a person's decision with a reason, which the package's users should be able to read. An empty changeset covers one that ships nothing.
- **Letting a range be rewritten** (`^18` to `^18 || ^19`, `5.x` to `5.1.0`). Rejected: it changes what the package accepts, not only the version it asks for.

## Consequences

- A package's users get a dependency update with its next release, not before. Where nothing else changes in a package, updates wait until someone writes a changeset; the notice on each release run names them.
- A changelog does not list the updates that shipped without a changeset.
- A lockfile is no manifest. Where the repository's root is itself a released package, its `package-lock.json` lies in the feeding workspace and an update of it still needs a changeset, unless the target's `ignore` names it.
- A composite action and an image (`docker://`) are not covered, so raising a version there still needs a changeset where a target ships the file.
