# Every target is versioned by Changesets; previews are snapshot releases

- Status: accepted
- Date: 2026-12-08
- Issue: #1281 (spec #1280; decided in #1249 and #1252)

## Context

release-kit ships targets of several kinds (npm packages, a Pages site, later Workers and container images). Some of them, a site or a Worker, have no registry that needs a version, and previews of a pull request or a branch push need a release of their own without a version anyone chose. The repository already versions its published packages with Changesets.

## Decision

Every target's workspace carries a Changesets version, the docs shell included, and the targets of one workspace share it: one version, one tag and one GitHub Release cover all of them. release-kit calls Changesets as a library (read, config, pre, assemble and apply the release plan), never its repository-wide `version` command, wrapped in one module and pinned exactly. A preview is a **snapshot release**: a release at a snapshot version deployed to a preview or staging lane without passing the release pull request, with no tag and no GitHub Release.

## Considered options

- **Versions only where a registry needs one.** Rejected: a site or a Worker would have no changelog, no tag to roll back to and no way into the same plan as a package.
- **Commit SHAs as the version of unversioned targets.** Rejected: two kinds of release identity, and nothing a person reads in a changelog.
- **Running the Changesets command line.** Rejected: its `version` is repository-wide, while each Project's release pull request may consume only its own changesets.

## Consequences

- A workspace that a target ships gains a version and a changelog if it had none.
- The release text is the Changesets entry; GitHub's generated notes are not used.
- `@changesets/*` is a runtime dependency, pinned exactly, and one module (`src/shared/api/changesets.ts`) imports it.
