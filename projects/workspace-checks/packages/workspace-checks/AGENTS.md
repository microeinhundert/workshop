# @microeinhundert/workspace-checks: agent instructions

These instructions add to the root [`AGENTS.md`](../../../../AGENTS.md) and the project's [`AGENTS.md`](../../AGENTS.md), which say where the code is and how the repository runs on the kit.

## Where new code goes

- **A built-in Check** is a constructor in its slice's `lib/`, added to `BUILT_IN_CONSTRUCTORS` (`src/features/config/model/built-in-constructors.ts`) and documented in the docs app's built-in Checks guide. It names nothing of any repository in its code and reads what a repository decides from the configuration.
- **A subcommand** is one module, `src/app/cli/<name>-command.ts`, added to `src/app/cli/workspace-checks-command.ts`. It wires a `features/<slice>/lib/` function and holds no logic of its own.
- **Dependencies** on shared workspace packages are devDependencies, which `vp pack` bundles, code and declarations, as it does every package that is not a dependency; `deps.onlyImport` in `vite.config.ts` fails the build where the bundle or a declaration would import any package but a dependency, and `BUNDLE.bundledWorkspaces` in `tooling/pack/bundle-config.ts` names them for the bundle's freshness. `effect` and `@effect/platform-node` are the only runtime dependencies, at the harness kit's versions.
- **A new configuration key, option, command or flag** needs its Schema `description` or `Flag.withDescription`: the docs app generates its reference pages from `tooling/reference/` (`print-reference.ts` prints what it reads), and the reference stays out of the bundle.

## How the repository consumes it

- The root names this package and `@microeinhundert/repository-checks`, which its configuration imports, as **peer** dependencies, as every workspace whose bin the root runs is ([Tooling](../../../../docs/conventions.md#tooling) says why).
- The root's `workspace:check` turbo task runs the bin from this package's build. No suite of the package checks the repository itself.
- The repository's own conventions are Checks of `repository-checks`, built with `checkConstructor` and placed in the root configuration as Checks written in code.

## Testing

- The tests import the package by its name and run its bin, so `turbo.json` builds `dist/` before this package's lint, type check and tests, and before those of `repository-checks`.
- The build records a SHA-256 of every source it is built from in `dist/sources.sha256` (`@microeinhundert/bundle-freshness`, told this package's sources by `tooling/pack/bundle-config.ts`: `src/`, the build configuration, the manifest without its scripts and devDependencies, and the bundled workspaces). `npm run test` rebuilds a stale `dist/` first (`pretest`, `tooling/pack/build-if-stale.ts`), and a direct `npx vp test` builds it under the lock in the global setup `tests/helpers/bundle-freshness.ts`, which stops the bin tests with the sources that changed where `WORKSPACE_CHECKS_TEST_NO_BUILD=true` keeps it from building, so no bin test passes against an old build. The tooling is shared with the other kits in `packages/bundle-freshness/` (a devDependency, never imported at run time).
- `tests/app/workspace-checks.packed.test.ts` reads what a dry run of `npm pack` would put into the tarball and fails when it holds anything but the build, the bin, the manifest, the README, `LICENSE` and `CHANGELOG.md`, or lacks one of them or an entry the manifest names.
- `tests/app/workspace-checks.bundle.test.ts` checks the runtime dependencies and that no module of `dist/` `require`s a package that is not one; the build itself fails on an `import` of such a package (`deps.onlyImport`).

## Releasing

The package is released by release-kit (ADR 0031) and versioned with Changesets; its Project is [`release.config.ts`](release.config.ts), which packs [`tooling/pack/npm-readme.md`](tooling/pack/npm-readme.md) as the tarball's README. Operating a release (the release pull request, a failed run, a rollback) follows release-kit's `releasing` skill.

- A pull request that changes what the package does for its users adds a changeset (`npx changeset` at the repository root, this package alone, `patch`, `minor` or `major`). A change to `tests/` or to `README.md` needs none (the target's `ignore`); any other change that ships nothing to users adds an empty one (`npx changeset add --empty`), since release-kit's `check` asks for one.
- The version is never set by hand. A prerelease train is declared in `release.config.ts` (`prerelease`), never with `npx changeset pre enter`, and only once a stable version is on npm, since npm makes a package's first version `latest`.
- A manual run of the workflow with `dry-run` rehearses a release and writes nothing.

### The first release

The manifest starts at `0.0.0` with a `minor` changeset (`.changeset/workspace-checks-first-release.md`), so the first release is `0.1.0`. The package is new on npm, which asks more of people than a later release does:

1. The repository admin runs `release-kit setup --config projects/workspace-checks/packages/workspace-checks/release.config.ts` from a checkout of `main`, signed in to `gh`. It creates the environments `workspace-checks/prod` and `workspace-checks/next` and names the missing secret (`NPM_TOKEN`); it writes no secret. "Allow GitHub Actions to create and approve pull requests" (Settings, Actions, General) must be on.
2. The first version is staged with the repository secret `NPM_TOKEN` (a granular token of the owner of the `@microeinhundert` scope with "Read and write (stage only)"), because npm's trusted publisher is set on a package settings page that exists only once the package is on npm.
3. The maintainer approves the staged `0.1.0` with two-factor authentication, with `release-kit approve` or on npmjs.com followed by a run of the workflow.
4. The maintainer then adds the trusted publisher on npmjs.com: GitHub Actions, owner `microeinhundert`, repository `workshop`, workflow `workspace-checks-release.yml`, no environment, "Allow npm dist-tag" on. Under "Publishing access" they require two-factor authentication and disallow tokens. Once no package of the scope stages with the token, the admin deletes `NPM_TOKEN` and the maintainer revokes the token.

Provenance comes with trusted publishing once the repository is public; npm does not attest a version published from a private one.
