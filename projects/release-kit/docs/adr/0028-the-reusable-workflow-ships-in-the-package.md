# The reusable workflow ships in the package, and a repository keeps a copy

- Status: accepted
- Date: 2026-12-10
- Issue: #1638 (amends [ADR 0022](0022-a-reusable-workflow-runs-the-cli.md))

## Context

ADR 0022 had other repositories call the reusable workflow in release-kit's own repository, pinned by commit. That repository is private. GitHub lets another repository call a private repository's workflow only once its owner opens access, and only from private repositories of the same owner. The jobs also read release-kit's version from the manifest at the workflow's commit, with the calling run's token, which cannot read another private repository. So no other repository could run the workflow.

## Decision

The reusable workflow ships in the npm package (`workflow/release-kit.yml`). A repository keeps it unchanged as `.github/workflows/release-kit.yml`, and its thin workflows call it as `./.github/workflows/release-kit.yml`.

- `release-kit workflow`, which needs no token, writes the copy where it is missing or differs, and `release-kit setup` does too.
- Each job passes the path of the workflow file it runs as `RELEASE_KIT_WORKFLOW`, and the command line refuses to run under a file other than the one it ships.
- `release-kit check` fails a pull request whose copy is missing or differs.

The file holds no version, so the comparison is of the whole file, and a release that bumps release-kit leaves the copy as it is. release-kit's own repository keeps its copy the same way.

## Considered options

- **A public mirror repository** that a release pushes the workflow to. Rejected: it needs a second repository and a token that can push to it, for a file the package can carry.
- **Callers among the owner's own repositories only**, with the workflow's access opened and a version passed in instead of read. Rejected: public repositories and other owners still could not call it.
- **A token input for the version read.** Rejected: it fixes the read but not the call, which GitHub refuses across owners.

## Consequences

- ADR 0022 rejected generated workflow files because a copy drifts and needs a check in every consumer. That check is now part of release-kit: the jobs refuse a stale copy, and the pull request check reports it first.
- Updating release-kit is two changes in one pull request: the dependency and the copy that `release-kit workflow` rewrites.
- Dependabot can update the dependency but not the copy, so its pull request fails the check until someone runs `npx release-kit workflow` on its branch and pushes the copy, which needs no token (#1683).
