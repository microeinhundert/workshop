# workspace-checks is a configurable kit of the harness kit's family

- Status: accepted, its deferred publishing superseded by [0031](0031-workspace-checks-is-published-and-shared-code-may-use-a-published-project-package.md) (the package is published from its own project folder)
- Date: 2026-12-10
- Issues: #1791, the first step of spec #1371

## Context

`@microeinhundert/workspace-checks` keeps the monorepo of projects honest (ADR 0015). It was a private package whose checks ran only as Vitest suites, with this repository's layout, scope and name lists written into its code, and it mixed checks any monorepo would want with checks only this repository wants. The harness kit already had the shape of a configurable tool, and the machinery behind that shape is the shared package `@microeinhundert/kit-foundation` (#1372, the harness kit's ADR 0019).

## Decision

workspace-checks becomes a standalone, configurable kit of the same family: a command line and a small library, built on `@microeinhundert/kit-foundation` and configured by the repository it checks.

- **Publishing is deferred; the package stays publish-ready** (superseded by ADR 0031). Its code names nothing of this repository and its build imports no private workspace.
- **The harness kit's conventions are the contract, and the harness kit wins a disagreement**: configuration files, entries, `extend`, failures, refusal texts, global flags, exit codes, exports and the bin's layout. A convention worth changing is changed in the harness kit first, by an issue of its own. What the foundation holds, workspace-checks takes from it. A Check is to workspace-checks what a Policy is to the harness kit, and a Violation what a refusing Decision is; entries carry no option that scopes to a hook, session or agent, since a Check has none.
- **A standalone package, not Policies of the harness kit.** These checks read every tracked file once per run and gate on an exit code, while a Policy answers a hook event of one agent session. The harness kit's `workspace-links` stays its own: it checks one checkout's install, not the repository's structure.
- **The layout is configuration, with this repository's layout as the default, and no presets.** The workspaces themselves are read from the root manifest, never listed. A preset is a shared configuration that `extend` can already reach.
- **The baseline lives in the consumer's repository**, keyed by entry id, and `baseline check` fails when it is stale. The configuration files and the baseline are left out of the text checks, since they name the projects and retired names by design.
- **The built-in checks are the ones any monorepo of projects would want.** They take every path and name of a repository as an option. This repository's own checks live in a private shared package that builds them with `checkConstructor`, and the root configuration places them as Checks written in code.
- **No built-in has a `defaultId`.** In the harness kit a default entry guards the kit itself. workspace-checks has no session to guard, and a check that ran in every configuration would force it on a repository that does not want it. So the configuration and `explain` show exactly what runs.
- **One wiring check per shared behaviour, no family-conformance suite**, which would restate what the foundation holds and tests once.

## Considered options

- **Make the checks Policies of the harness kit.** Rejected: these gate CI over the whole repository, and a shared package cannot depend on a project (ADR 0015).
- **Ship layout presets (this repository's, Nx, pnpm-only).** Rejected until a consumer asks: one configurable layout covers them.
- **Keep the name lists and the record in the package.** Rejected: every message would point into the package's internals, and a consumer could not keep its own.
- **Make every check built-in.** Rejected: some encode this repository's own conventions and files, and would name it in the package's code.

## Consequences

- The package bundles `@microeinhundert/kit-foundation` and the private helpers it imports, so its only runtime dependencies are `effect` and `@effect/platform-node` at the harness kit's pins.
- A change to the foundation changes both kits; the wiring checks show which behaviour a kit stopped receiving.
- The repository-local package carries this repository's specifics and is never published.
