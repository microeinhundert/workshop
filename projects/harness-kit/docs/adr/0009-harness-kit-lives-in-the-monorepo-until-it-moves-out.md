# harness-kit and shell-syntax live in this monorepo under `@microeinhundert/*` until they move out

- Status: accepted, partly superseded by [0013](0013-harness-kit-is-published-from-the-monorepo.md) (harness-kit is published now, as `@microeinhundert/harness-kit`) and by the repository's [0015](../../../../docs/adr/0015-one-monorepo-of-projects.md) (harness-kit stays in this repository, in `projects/harness-kit/`)
- Date: 2026-11-30
- Issue: #644 (part of #643)

## Context

harness-kit is meant for any project, not only this one, and will become its own project with published packages. Today it is built here, next to its first consumer, this repository's own Claude Code hooks (`harness.config.ts`), with this repository's tooling, house rules and review agents.

## Decision

`projects/harness-kit/packages/harness-kit` (`@microeinhundert/harness-kit`) and `projects/harness-kit/packages/shell-syntax` (`@microeinhundert/harness-kit-shell-syntax`) are private workspace packages under the house scope, following every convention of this repository. Nothing is published yet. They depend only on shared workspace packages (`@microeinhundert/effect-kit`, `@microeinhundert/test-kit`, the config presets), never on app code, so the move stays a copy.

`effect` and `@effect/platform-node` are pinned dependencies, and harness-kit re-exports Effect as `@microeinhundert/harness-kit/effect`, so custom Policies never load a second copy. The hook bin runs `vp pack` output rather than source, to keep a warm `PreToolUse` hook under 200 ms (the source-run CLI of the hooks package it replaced took about 610 ms).

## Considered options

- **Publish now under a personal npm scope.** Rejected for now: a release workflow, a scope and a break from the `@microeinhundert/*` names, before anyone outside this repository uses it.
- **A separate repository from the start.** Rejected: the first consumer, the tooling and the reviewers are here.

## Consequences

- Superseded by ADR 0013: the move-out (#667) was to choose the npm scope and add the release workflow and the build of the libraries for publishing; harness-kit is now published from this repository to GitHub Packages as `@microeinhundert/harness-kit`, released by `harness-kit@x.y.z` tags (#736, #737), and the move-out keeps only the move itself.
- A dependency on app code is a design error, caught in review until the move.
