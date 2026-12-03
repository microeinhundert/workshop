# harness-kit is published to the npm registry by trusted publishing

- Status: accepted
- Date: 2026-12-03
- Issue: #1160; supersedes the registry of [0013](0013-harness-kit-is-published-from-the-monorepo.md)

## Context

ADR 0013 published the kit to GitHub Packages because the release workflow could publish there with its own token. GitHub Packages serves npm packages only to a signed-in client, so every project that installs the kit needs an `.npmrc` entry for the `@microeinhundert` scope and a token that may read packages, which is the first thing the installation guide had to teach. No version had been published yet, so nobody depends on the GitHub Packages location.

The npm registry serves a public package to anyone, with no configuration. npm's trusted publishing lets a GitHub Actions workflow publish without a long-lived token: the job's OIDC token, which names the repository, the workflow file and the environment, is traded for a short-lived token that can publish this one package.

## Decision

harness-kit is published to the public npm registry (`registry.npmjs.org`) as `@microeinhundert/harness-kit`, from the release workflow, by trusted publishing. Everything else in ADR 0013 holds: the name, what ships, the `harness-kit@x.y.z` tags on `main` and the manifest's `version` as the one source of the version.

- **Manifest.** `publishConfig` names the registry and `access: public`. `repository`, `homepage`, `bugs` and `keywords` fill the package's page. The tarball's README is one written for npm (`tooling/pack/npm-readme.md`), since the contributors' README links into files the package does not ship.
- **Workflow.** Only the `publish` job may publish: it runs in the `npm` environment, holds `id-token: write`, and checks that its npm can publish by trusted publishing (11.5.1 or later). A prerelease is published under the `next` dist-tag, so a bare install keeps getting the newest release.
- **The first publish.** npm configures a trusted publisher only for a package that already exists, so the first release publishes with an `NPM_TOKEN` secret of the `npm` environment, which npm uses only when trusted publishing does not answer. Once the package exists, the trusted publisher is configured (`.github/workflows/harness-kit-release.yml`, environment `npm`), the token is deleted and revoked, and the package's settings disallow publishing with tokens.
- **Provenance.** npm attests where a version was built only when it publishes by trusted publishing from a public repository. The manifest does not ask for provenance, which would fail a publish from this private repository; the first release published after the repository turns public carries provenance without a change.

## Considered options

- **Keep GitHub Packages.** Rejected: every installing project needs a scope entry and a token, for a package meant to be public.
- **Publish to npm with a long-lived token.** Rejected: a token in the repository's secrets can publish from any workflow and outlives its need; trusted publishing ties the publish to one workflow file and one environment. The token stays only for the first publish.
- **Publish under an unscoped name.** Rejected: the scope names the owner and keeps the name the workspace and the docs already use.

## Consequences

- Installing the kit is `npm install --save-dev @microeinhundert/harness-kit`, with no `.npmrc` or token; the installation guide says so.
- A maintainer sets up, once, the npm scope, the `npm` environment, the first publish and the trusted publisher, as the kit's README describes under "Releasing".
- Moving the release workflow to another file or environment breaks publishing until the trusted publisher on npm names the new one.
