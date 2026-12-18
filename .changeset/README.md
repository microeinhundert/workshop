# Changesets

The pending changes of the packages this repository publishes to npm, one Markdown file each, written by [Changesets](https://github.com/changesets/changesets). A pull request that changes what a published package does adds one:

```sh
npx changeset
```

It asks for the packages, the bump (patch, minor or major) and a note for the changelog. The release workflow of the package's project turns the pending changesets into a release pull request, and releases the version once that pull request is merged. One changeset names the packages of one project only. A change to a released package that ships nothing still needs a changeset under the repository's release check, an empty one (`npm run changeset:empty`, which runs `changeset add --empty` and formats the file it writes, since the root format check fails on it as written), unless its project's release configuration ignores the files it touches (its target's `ignore`, such as tests and contributor docs); the next release pull request deletes an empty changeset.

## Dependents are never bumped

`config.json` sets `bumpVersionsWithWorkspaceProtocolOnly`, so Changesets counts only `workspace:` ranges as a dependency between workspaces. npm has no `workspace:` protocol, so every internal range here (`^x.y.z`, `*`) is ignored: **a package is never released because a dependency of it was**, and a changeset releases exactly the packages it names. This is intended. Each project releases on its own, and a release of a shared package must not ripple version bumps into other projects ([ADR 0015](../docs/adr/0015-one-monorepo-of-projects.md)). JSON allows no comment, so this section records it.

When a dependent needs a release (it uses the new behaviour, or its range must move), change its range in its `package.json` and add a changeset that names it. Removing the setting would turn dependent bumps on for every range, so do that only as a decision of its own. A release tool added later reads the same setting and gets the same result.
