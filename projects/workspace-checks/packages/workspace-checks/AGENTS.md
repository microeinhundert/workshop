# @microeinhundert/workspace-checks: agent instructions

These instructions add to the root [`AGENTS.md`](../../../../AGENTS.md) and the project's [`AGENTS.md`](../../AGENTS.md), which say where the code is and how the repository runs on the kit.

## Where new code goes

- **A built-in Check** is a constructor in its slice's `lib/`, added to `BUILT_IN_CONSTRUCTORS` (`src/features/config/model/built-in-constructors.ts`) and documented in the docs app's built-in Checks guide. The constructor is a module of its own, `<check>-constructor.ts`, beside the module that finds the Violations; the short constructors of one family stand together (`name-constructors.ts`, `workspace-constructors.ts`), and `mcp-parity.ts` alone holds both, since comparing two vendors' files is all it does.
- **A module that reads one vendor's files** names the vendor (`codex-mcp-servers.ts`), and what the vendors share stands apart (`mcp-server.ts`).
- **A subcommand** is added to `src/app/cli/workspace-checks-command.ts`.
- **Runtime dependencies** are `effect` and `@effect/platform-node` alone, at the harness kit's versions.
- **The reference** of the docs app is generated from `tooling/reference/` (`print-reference.ts` prints what it reads), which stays out of the bundle.

## How the repository consumes it

- The root's `workspace:check` turbo task runs the bin from this package's source (`MICROEINHUNDERT_SOURCE=true`, which the kit launcher `bin/kit-launcher.mjs` reads, a copy of kit-foundation's that the repository's `kit-launchers` Check keeps equal to it): under the export condition `microeinhundert-source` the manifest maps every entry to its `src/` module, so the root configuration and `repository-checks` load the same modules as the bin and no build is needed. The committed stand-in `bin/workspace-checks.mjs` falls back to `src/` the same way where `dist/` is missing or cannot be loaded and `src/` is there, as it is only in this repository. No suite of the package checks the repository itself.
- The repository's own conventions are Checks of `repository-checks`, built with `checkConstructor` and placed in the root configuration as Checks written in code.

## Testing

- The tests import the package by its name and run its bin, so `turbo.json` builds `dist/` before this package's lint, type check and tests, and before those of `repository-checks`.
- The build records a SHA-256 of every source it is built from in `dist/sources.sha256` (`@microeinhundert/bundle-freshness`, told this package's sources by `tooling/pack/bundle-config.ts`: `src/`, the build configuration, the manifest without its scripts and devDependencies, and the bundled workspaces). [A stale build](../../../../docs/conventions/test-runs.md#a-stale-build) says when it is rebuilt; under `WORKSPACE_CHECKS_TEST_NO_BUILD=true` the bin tests stop with the sources that changed, so none passes against an old build.
- `tests/app/workspace-checks.packed.test.ts` reads what a dry run of `npm pack` would put into the tarball and fails when it holds anything but the build, the bin, the manifest, the README, `LICENSE` and `CHANGELOG.md`, or lacks one of them or an entry the manifest names.
- `tests/app/workspace-checks.bundle.test.ts` checks the runtime dependencies and that no module of `dist/` `require`s a package that is not one, which the build itself does not see.

## Releasing

The package is released by release-kit (ADR 0031) and versioned with Changesets; its Project is [`release.config.ts`](release.config.ts), which packs [`tooling/pack/npm-readme.md`](tooling/pack/npm-readme.md) as the tarball's README. A change adds the changeset [Releases](../../../../docs/conventions/releases.md) asks for, naming this package alone; its `tests/`, README and agent instructions are the target's `ignore`. Operating a release (the release pull request, a failed run, a rollback) follows release-kit's `releasing` skill.
