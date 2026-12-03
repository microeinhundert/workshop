# harness-kit is published from this monorepo to GitHub Packages as `@microeinhundert/harness-kit`

- Status: accepted, amended by the repository's [0015](../../../../docs/adr/0015-one-monorepo-of-projects.md) (the project's folder and release tags of every project); its registry, GitHub Packages, and its hand-set version and hand-pushed tags superseded by [0017](0017-harness-kit-is-published-to-npm-by-trusted-publishing.md) (the npm registry, by trusted publishing, versioned with Changesets from 1.0.0)
- Date: 2026-12-01
- Issue: #735 (part of #643); partly supersedes [0009](0009-harness-kit-lives-in-the-monorepo-until-it-moves-out.md)

## Context

ADR 0009 kept harness-kit private under `@microeinhundert/*` until it moves into its own project (#667), and left the npm scope, the release workflow and publishing to that move. The kit is now complete enough for another project to use, and waiting for the move-out keeps it from anyone outside this repository. Its build already bundles everything a hook needs into `dist/` (`projects/harness-kit/packages/harness-kit/docs/bin.md`), so publishing it needs a name, a registry, a version and a release, not a new repository.

## Decision

harness-kit is published now, from this repository, to GitHub Packages, without waiting for the move-out.

- **Name.** GitHub Packages accepts a package only under the scope of the repository's owner, so the published name is `@microeinhundert/harness-kit`. It is used everywhere in the workspace (imports, configurations, docs, settings), not only in the published manifest, so no `@microeinhundert/harness-kit` remains (#736).
- **What ships.** One package with its bin, its subpath exports and their type declarations. `@microeinhundert/harness-kit-shell-syntax` stays an internal workspace package: it is bundled into harness-kit's build, never a dependency of the published package, and is not published on its own; nor is any other workspace package the kit uses (`@microeinhundert/effect-kit`).
- **Releases.** A release is a tag `harness-kit@x.y.z` on a commit of `main`, apart from the Site's `v*` tags, which the Site's release workflow keeps. A workflow triggered by that tag verifies the commit, publishes the package and creates a GitHub release (#737).
- **Version.** The `version` field of `projects/harness-kit/packages/harness-kit/package.json` is the one source of the version, following semantic versioning from `0.1.0`. A pull request sets it (`npm version <x.y.z> --no-git-tag-version` in the package, which updates the lockfile too); once it is merged, the maintainer tags that commit with the same version. The release workflow refuses a tag that does not match the manifest, and nothing derives the version from commits or tags.
- **Docs.** harness-kit's documentation is a site built in this repository and served from the repository's GitHub Pages (#738, #739).

## Considered options

- **Wait for the move-out, as ADR 0009 decided.** Rejected: the move-out also carries v2 work (#667), so nobody outside could use the kit until then.
- **Publish to the npm registry.** Rejected for now: it needs an npm scope and a token outside the repository, while GitHub Packages publishes with the workflow's own token.
- **Keep `@microeinhundert/harness-kit` inside the workspace and rename only when packing.** Rejected: an example, a configuration or a doc in the repository would name a package nobody can install.
- **Publish `@microeinhundert/harness-kit-shell-syntax` too.** Rejected: nothing outside the kit uses it yet, and a second package doubles the releases.

## Consequences

- Installing the package needs a registry entry for the `@microeinhundert` scope in the installing project's `.npmrc` and a token that may read packages, which the installation guide explains (#741).
- The rest of ADR 0009 holds: the kit keeps this repository's conventions, depends on no app code, and runs its bin from the bundled build. The move-out (#667) no longer decides the scope or adds the release; it keeps only the move itself and its v2 work.
- Moving the repository to another owner changes the scope, and so the package name.
