# On npm, approval state lives on GitHub

- Status: accepted
- Date: 2026-12-08
- Issue: #1281 (spec #1280; decided in #1265 and #1266)

## Context

npm stages a version for a person to approve with two-factor authentication. A later run sees only approved versions and dist-tags, never a version that is pending or was rejected, and a rejection frees the version number. npm's trusted-publisher entry names a workflow file and, optionally, an environment, but no branch.

## Decision

GitHub holds the approval state npm hides. The release's tag marks a version as handled: it is created, with a draft GitHub Release, when the version is staged. An approval is seen by the next run, which finds the version in the registry and publishes the draft. A rejection is a Deployment status (`failure` with `release-kit: rejected`); the draft is deleted and the tag kept, so the freed version is never staged again. Staging is the default way to publish to npm, since the trusted-publisher entry cannot restrict branches; publishing directly is designed for later, behind an environment branch policy.

## Considered options

- **Reading approval from npm.** Impossible: npm exposes neither pending nor rejected versions.
- **Deleting the tag on rejection.** Rejected: the freed version would look unreleased and be staged again.
- **Publishing directly.** Deferred: without a branch restriction in the entry, any branch's workflow run could publish.

## Consequences

- A rejected npm version leaves a tag with no release, and the next changeset bumps past it.
- `release-kit approve` and `release-kit reject` are local commands for the maintainer, and a `reject` input of the manual run records a rejection.
- An npm target's first release must be stable (ADR 0027).
