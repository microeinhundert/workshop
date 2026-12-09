# A Project's prerelease train is declared in its configuration, not in Changesets' pre.json

- Status: accepted
- Date: 2026-12-08
- Issue: #1281 (spec #1280; decided in #1272 and #1277)

## Context

Changesets' pre mode is one repository-wide train recorded in `.changeset/pre.json`. Several Projects share one `.changeset/` folder, and each Project's release pull request consumes only its own changesets, so one Project's prereleases must not put every other Project into a train.

## Decision

A Project starts a prerelease train with `prerelease: "<tag>"` in its `release.config.ts` and ends it by removing the key. release-kit passes that pre state (`{ mode: "pre", tag }`) to Changesets' `assembleReleasePlan` for that Project only; a `.changeset/pre.json` is refused. The train covers every target of the Project and uses the same release pull request; prereleases go to the lane of their pre tag, and snapshot releases keep working. During a train the Project makes no stable release and no follow-on release, and an npm target's first release must be stable.

## Considered options

- **Changesets' `pre.json`.** Rejected: it would put every Project sharing `.changeset/` into the train.
- **A prerelease per target.** Rejected: a Project's targets share versions per workspace and one release pull request.

## Consequences

- Starting or ending a train is a reviewed change to a Project's configuration.
- Hotfix releases from a maintenance branch during a train are out of scope for now.
