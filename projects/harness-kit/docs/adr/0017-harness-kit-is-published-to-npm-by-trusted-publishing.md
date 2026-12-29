# harness-kit is published to the npm registry by trusted publishing, versioned with Changesets from 1.0.0

- Status: accepted, its publish amended by [0018](0018-harness-kit-releases-are-staged-and-approved.md) (each version is staged and a maintainer approves it with two-factor authentication); its workflow, tags and release superseded by [0028](0028-harness-kit-is-released-by-release-kit.md) (release-kit releases the kit)
- Date: 2026-12-03
- Issues: #1160, #1162; supersedes the registry and the versioning of [0013](0013-harness-kit-is-published-from-the-monorepo.md)

## Context

ADR 0013 published the kit to GitHub Packages because the release workflow could publish there with its own token. GitHub Packages serves npm packages only to a signed-in client, so every project that installs the kit needs an `.npmrc` entry for the `@microeinhundert` scope and a token that may read packages, which is the first thing the installation guide had to teach. No version had been published yet, so nobody depends on the GitHub Packages location.

ADR 0013 also had a person set the version in the manifest and push the matching tag, so a release depended on someone remembering both, and the changelog was GitHub's list of every pull request of the whole repository since the last tag.

The npm registry serves a public package to anyone, with no configuration. npm's trusted publishing lets a GitHub Actions workflow publish without a long-lived token: the job's OIDC token, which names the repository, the workflow file and the environment, is traded for a short-lived token that can publish this one package.

## Decision

harness-kit is published to the public npm registry (`registry.npmjs.org`) as `@microeinhundert/harness-kit`, from the release workflow, by trusted publishing, and versioned with Changesets, starting at 1.0.0. The name, what ships, the `harness-kit@x.y.z` tags and the manifest's `version` as the one source of the version still hold from ADR 0013; the version is no longer set by hand, and no person pushes a tag.

- **Versions.** A pull request that changes what the kit does for its users adds a changeset: the bump (patch, minor or major) and a note. On `main`, the workflow applies the pending changesets on the branch `changeset-release/main` (the manifest's version, the lockfile, `CHANGELOG.md`) and keeps one pull request open for them; merging it is the release. Changesets versions only the kit, the one package not marked private, and leaves the ranges between workspaces (`*`, never `workspace:`) alone. The first version is 1.0.0: the kit's configuration format and command line are the interface its users build on, and semantic versioning promises them nothing below 1.0.0.
- **Releases.** A version on `main` that no `harness-kit@<version>` tag names, with no changeset pending, is verified by CI, packed, published, and then tagged on that commit, with a GitHub release whose notes are the version's changelog entry.

- **Manifest.** `publishConfig` names the registry and `access: public`. `homepage` (the public docs) and `keywords` fill the package's page. `repository` names this repository and the package's directory even while the repository is private: npm's trusted publishing requires its `url` to match the repository the workflow runs in, and provenance names it (#1267, which reverses the removal of #1198 for `repository`). `bugs` stays out while the repository is private, since its issues would be a link a reader cannot open. The tarball's README is one written for npm (`tooling/pack/npm-readme.md`), since the contributors' README links into files the package does not ship.
- **Workflow.** Only the `publish` job may publish: it runs in the `npm` environment, holds `id-token: write`, and checks that its npm can publish by trusted publishing (11.5.1 or later). A prerelease is published under the `next` dist-tag, so a bare install keeps getting the newest release.
- **The first publish.** npm configures a trusted publisher only for a package that already exists, so the first release publishes with an `NPM_TOKEN` secret of the `npm` environment, which npm uses only when trusted publishing does not answer. Once the package exists, the trusted publisher is configured (`.github/workflows/harness-kit-release.yml`, environment `npm`), the token is deleted and revoked, and the package's settings disallow publishing with tokens.
- **Provenance.** npm attests where a version was built only when it publishes by trusted publishing from a public repository. The manifest does not ask for provenance, which would fail a publish from this private repository; the first release published after the repository turns public carries provenance.

## Considered options

- **Keep the hand-set version and the hand-pushed tag.** Rejected: two manual steps per release, and no changelog of the kit's own.
- **Derive the bump from commit messages (release-please, semantic-release).** Rejected: it needs every commit that touches the kit to follow Conventional Commits, which this repository's commits do not; a changeset states the bump and the user-facing note where the change is reviewed.
- **Changesets' own action and `changeset publish`.** Rejected: its publish names tags `@microeinhundert/harness-kit@<version>` and publishes from the job that holds the version pull request's write access; the workflow keeps its verified, packed tarball, the trusted publisher's single `publish` job and the `harness-kit@` tags.
- **Keep GitHub Packages.** Rejected: every installing project needs a scope entry and a token, for a package meant to be public.
- **Publish to npm with a long-lived token.** Rejected: a token in the repository's secrets can publish from any workflow and outlives its need; trusted publishing ties the publish to one workflow file and one environment. The token stays only for the first publish.
- **Publish under an unscoped name.** Rejected: the scope names the owner and keeps the name the workspace and the docs already use.

## Consequences

- Installing the kit is `npm install --save-dev @microeinhundert/harness-kit`, with no `.npmrc` or token; the installation guide says so.
- A maintainer sets up, once, the npm scope, the `npm` environment, Actions' permission to open pull requests, the first publish and the trusted publisher ([Releasing](../../packages/harness-kit/docs/agents/releasing.md)).
- Every change to the kit's behaviour carries a changeset; one without it is released only with the next change that has one, and its note is missing from the changelog.
- Moving the release workflow to another file or environment breaks publishing until the trusted publisher on npm names the new one.
