# @microeinhundert/workspace-checks: agent instructions

These instructions add to the root [`AGENTS.md`](../../../../AGENTS.md) and the project's [`AGENTS.md`](../../AGENTS.md), which say where the code is and how the repository runs on the kit.

## Where new code goes

- **A built-in Check** is a constructor in its slice's `lib/`, added to `BUILT_IN_CONSTRUCTORS` (`src/features/config/model/built-in-constructors.ts`) and documented in the docs app's built-in Checks guide. The constructor is a module of its own, `<check>-constructor.ts`, beside the module that finds the Violations; the short constructors of one family stand together (`name-constructors.ts`, `workspace-constructors.ts`), and `mcp-parity.ts` alone holds both, since comparing two vendors' files is all it does.
- **A module that reads one vendor's files** names the vendor (`codex-mcp-servers.ts`), and what the vendors share stands apart (`mcp-server.ts`).
- **A subcommand** is added to `src/app/cli/workspace-checks-command.ts`.
- **Runtime dependencies** are `effect` and `@effect/platform-node` alone, at the harness kit's versions.
- **The reference** of the docs app is generated from `tooling/reference/` (`print-reference.ts` prints what it reads), which stays out of the bundle.

## How the repository consumes it

- The root's `workspace:check` script runs the bin from this package's source (`MICROEINHUNDERT_SOURCE=true`), so no build is needed: under the export condition `microeinhundert-source` the manifest maps every entry to its `src/` module, and the root configuration and `repository-checks` load the same modules as the bin. The committed stand-in `bin/workspace-checks.mjs` falls back to `src/` the same way where `dist/` is missing or cannot be loaded and `src/` is there, as it is only in this repository. No suite of the package checks the repository itself.
- The repository's own conventions are Checks of `repository-checks`, built with `checkConstructor` and placed in the root configuration as Checks written in code.

## Testing

- The tests import the package by its name and run its bin, so the `pre` hooks of the manifests build `dist/` before this package's lint, type check and tests, and before those of `repository-checks`.
- [A stale build](../../../../docs/conventions/tests.md#a-stale-build) says when it is rebuilt; under `WORKSPACE_CHECKS_TEST_NO_BUILD=true` the bin tests stop with the sources that changed, so none passes against an old build.

## Releasing

The package is released by release-kit and versioned with Changesets; its Project is [`release.config.ts`](release.config.ts), which packs [`tooling/pack/npm-readme.md`](tooling/pack/npm-readme.md) as the tarball's README. A change adds the changeset [Releases](../../../../docs/conventions/releases.md) asks for, naming this package alone; its `tests/`, README and agent instructions are the target's `ignore`. Operating a release (the release pull request, a failed run, a rollback) follows release-kit's `releasing` skill.
