# workspace-checks is published, and shared code may depend on a project's published package

- Status: accepted
- Date: 2026-12-11
- Issues: #1845, the first step of #1844. It supersedes the "Publishing is deferred" point of [ADR 0030](0030-workspace-checks-is-a-configurable-kit.md) and amends the boundary rule of [ADR 0015](../../../../docs/adr/0015-one-monorepo-of-projects.md).

## Context

ADR 0030 kept `@microeinhundert/workspace-checks` publish-ready but private in `packages/`, to move into a project folder of its own once publishing was decided. The owner has now decided to publish it to npm, with a docs contribution. A published package belongs in a project: its releases are tagged after it, its docs are served under its name, and its release workflow is named after it (ADR 0015).

The move collides with the boundary rule. `@microeinhundert/repository-checks`, the shared package that holds this repository's own Checks, is built on workspace-checks' `checkConstructor`, and the root configuration imports both. ADR 0015 says a shared package depends on no project, so once workspace-checks sits in `projects/`, repository-checks may no longer depend on it.

## Decision

workspace-checks is published from its own project folder, `projects/workspace-checks/`, and released through the repository's release tool (#1280), staged and approved by a maintainer like the other published projects.

The boundary rule gains one exception: **a shared package may depend on a project's published package** through a dependency entry of its manifest, as it would on any npm package. A published package is one whose manifest does not mark it `private`. A project's private packages stay out of reach of shared code, and nothing else of the rule changes: a project still reaches another only through a dependency its manifest declares, and a project's name still appears outside its folder only at a consumption point.

The `dependency` check of workspace-checks holds the exception: it reports a shared workspace that lists a project's private package in any dependency field, and lets one that lists a project's published package pass. `turbo boundaries` needs no change, since its tags sort workspaces by kind (`app`, `config`, `library`, `tooling`), not by whether they are shared.

## Considered options

- **Fold repository-checks into the workspace-checks project.** Rejected: repository-checks holds this repository's own conventions (the Effect playbook's primitive map, the coverage scripts, the workflow checks), which ADR 0030 keeps out of the published package, and a project's package carrying them would make the project this repository's instead of a tool any monorepo can use.
- **Publish from `packages/`.** Rejected: every other published package of the repository lives in a project, with its releases, docs and workflows named after it. A published shared package would be a second shape for the same thing, and its name could not appear in the release workflow and docs that publishing needs without breaking the consumption-point rule.

## Consequences

- A shared package that depends on a published project package consumes it as any npm consumer would: through its public exports, at the version the workspace resolves, with the project's name at a consumption point (the dependency entry and the imports).
- Marking a project's package `private` takes it out of reach of shared code; removing the mark is a decision to publish it, not a way around the boundary.
- `@microeinhundert/repository-checks` stays a private shared package and is never published.
- Moving the package into `projects/workspace-checks/` (#1846) adds its glossary, glossary-map entry, project label and the consumption points of its name, as ADR 0030 foresaw.
