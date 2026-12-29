# Changesets

This folder contains the pending changes of the packages and the site that this repository publishes. Each change is one Markdown file in the form of [Changesets](https://github.com/changesets/changesets). [Releases](../docs/conventions/releases.md) says when a change needs a changeset and how to write it.

The release workflow of a project turns its pending changesets into a release pull request. When that pull request merges, the workflow releases the version. The next release pull request deletes an empty changeset.

## Dependents are never bumped

**A release of a package never releases the packages that depend on it.** A changeset releases only the packages that it names. This is intended: each project releases on its own, and a shared package must not cause version bumps in other projects ([ADR 0015](../docs/adr/0015-one-monorepo-of-projects.md)).

The setting `bumpVersionsWithWorkspaceProtocolOnly` in `config.json` causes this. With it, Changesets counts only `workspace:` ranges as dependencies between workspaces. npm has no `workspace:` protocol, so Changesets ignores every internal range here (`^x.y.z`, `*`). This section records the reason because JSON allows no comment.

A dependent needs a release when it uses the new behaviour or when its range must move. Then change the range in its `package.json` and add a changeset that names it.

Do not remove the setting as part of another change. Without it, every range causes bumps of its dependents. Other release tools read the same setting and get the same result.
