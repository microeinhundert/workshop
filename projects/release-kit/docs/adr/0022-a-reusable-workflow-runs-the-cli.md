# A reusable workflow is the entry point and runs the command line

- Status: accepted; how other repositories get the workflow is amended by [ADR 0028](0028-the-reusable-workflow-ships-in-the-package.md)
- Date: 2026-12-08
- Issue: #1281 (spec #1280; decided in #1248, #1254 and #1264)

## Context

release-kit must own several jobs of a release (plan, release pull request, verify, build, publish, release, deploy, teardown), each with its own permissions, environment and concurrency, while a consuming repository keeps as little workflow code as it can. npm's trusted publishing names the workflow file that publishes.

## Decision

One reusable workflow, `.github/workflows/release-kit.yml`, is the entry point: a Project's thin workflow holds only its triggers, the permission ceiling, `secrets: inherit` and the configuration path, and calls it (locally here, pinned by full SHA elsewhere). Each job of the reusable workflow runs a subcommand of the release-kit command line from the consumer's own install. npm publishes from inside the reusable workflow, since npm matches the calling workflow (`workflow_ref`). The reusable workflow carries its release-kit version as a constant, and the command line fails when the two differ.

## Considered options

- **A JavaScript Action.** Rejected: one step cannot own several jobs, their environments and their concurrency.
- **Generated workflow files.** Rejected: a generated file drifts from its generator and needs a check of its own in every consumer.
- **Publishing from the thin workflow.** Dropped once a trusted staged publish through the reusable workflow was shown to work (#1264).

## Consequences

- The thin workflow's file name is what a trusted publisher names, so a Project keeps its workflow's file name across a cutover.
- The CLI and the reusable workflow are released together; a mismatch is an actionable failure, not a silent skew.
- Uploading and downloading artifacts are steps of the reusable workflow, not of the command line.
