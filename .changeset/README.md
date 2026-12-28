# Changesets

The pending changes of the packages and the site this repository publishes, one Markdown file each, in the form of [Changesets](https://github.com/changesets/changesets). [Releases](../docs/conventions/releases.md) says when a change needs one and how it is written. The release workflow of the package's project turns the pending changesets into a release pull request, and releases the version once that pull request is merged; the next one deletes an empty changeset.

## Dependents are never bumped

`config.json` sets `bumpVersionsWithWorkspaceProtocolOnly`, so Changesets counts only `workspace:` ranges as a dependency between workspaces. npm has no `workspace:` protocol, so every internal range here (`^x.y.z`, `*`) is ignored: **a package is never released because a dependency of it was**, and a changeset releases exactly the packages it names. This is intended. Each project releases on its own, and a release of a shared package must not ripple version bumps into other projects ([ADR 0015](../docs/adr/0015-one-monorepo-of-projects.md)). JSON allows no comment, so this section records it.

When a dependent needs a release (it uses the new behaviour, or its range must move), change its range in its `package.json` and add a changeset that names it. Removing the setting would turn dependent bumps on for every range, so do that only as a decision of its own. A release tool added later reads the same setting and gets the same result.
