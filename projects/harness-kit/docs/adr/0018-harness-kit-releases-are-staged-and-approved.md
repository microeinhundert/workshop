# harness-kit releases are staged on npm and approved by a maintainer with two-factor authentication

- Status: accepted, its workflow, tags, release and rejection superseded by [0028](0028-harness-kit-is-released-by-release-kit.md) (release-kit stages, tags and records a rejection; the staging and the approval stand)
- Date: 2026-12-04
- Issues: #1190, #1193; amends the publish of [0017](0017-harness-kit-is-published-to-npm-by-trusted-publishing.md)

## Context

ADR 0017 had the release workflow publish each version directly: the first with an `NPM_TOKEN` secret, every later one by trusted publishing. The first release, 1.0.0, failed: the `npm` environment's token is a stage-only granular access token for the `@microeinhundert` scope, and npm answers a direct `npm publish` with such a token as if the package did not exist (`E404 Not Found - PUT`).

npm's staged publishing splits a publish in two. `npm stage publish` puts a version on the registry, private, without asking for two-factor authentication, so a workflow can run it. A maintainer then approves the staged version with two-factor authentication, on npmjs.com or with `npm stage approve <id>`, and only then is it public. A stage-only token can do nothing else that publishes. npm recommends staging for automated workflows, plans to end direct publishing with tokens that bypass two-factor authentication in January 2027, and lets a trusted publisher be limited to staging (`--allow-stage-publish`). Staging needs npm 11.15.0 or later.

## Decision

The release workflow stages each version instead of publishing it, and a maintainer approves it with two-factor authentication. Everything else in ADR 0017 holds: the registry, the name, Changesets, the tags and the GitHub release.

- **Workflow.** The `publish` job runs `npm stage publish` on the verified tarball (`--tag next` for a prerelease), after checking that its npm can stage (11.15.0 or later). It writes the staged version and the approval command, with the stage id npm prints, to the run's summary.
- **Tag and release.** The job tags the commit and creates the GitHub release once the version is staged, as it did once it was published. A tag marks the version as handled, so a later push to `main` does not stage it again, which npm refuses for a version already staged. The release notes' install command works once the version is approved.
- **Credentials.** The `NPM_TOKEN` secret of the `npm` environment is a stage-only token of the scope's owner. Once the package exists, a trusted publisher limited to staging (`npm trust github … --allow-stage-publish`) replaces it, and the token is deleted and revoked.
- **A rejected version.** A maintainer who rejects a staged version (`npm stage reject <id>`) deletes its tag and GitHub release, and fixes the problem in a new version.

## Considered options

- **A token that may publish directly and bypasses two-factor authentication.** Rejected: any workflow that reads the secret can publish without a person, and npm is ending such tokens in January 2027.
- **Publish by trusted publishing alone.** Not possible for the first version: npm trusts a workflow only for a package that already exists. Later versions can, but a person's approval is the check trusted publishing lacks.
- **Tag only after approval.** Rejected: the workflow cannot see the approval, so a later push would stage the version again and fail until someone tagged it by hand.

## Consequences

- No version reaches npm until a maintainer approves it with two-factor authentication. A release run that succeeds has staged the version, not published it, and its summary says what to approve.
- A tag and a GitHub release can exist for a version that is still waiting for approval, or that was rejected, until a maintainer acts on it.
- The `npm` environment's token can stage and do nothing that publishes on its own, so leaking it cannot put a version on npm.
