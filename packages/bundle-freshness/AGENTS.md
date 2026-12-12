# bundle-freshness: agent instructions

Adds to the root `AGENTS.md`.

- **A devDependency, never a runtime import**: a kit takes the package as a devDependency for its `pretest` step, its global setup and its build; the bundle it ships imports nothing of it, and `deps.onlyImport` of the kit's `vite.config.ts` fails the build if it did.
- **Parameterised, with no kit's knowledge**: what a kit tells the guard is a `BundleConfig` (`src/shared/model/bundle-config.ts`: its bundled workspaces, its own sources, its entry, the variable that switches the build off and the advice its messages end with). Names of one kit (`<KIT>_TEST_NO_BUILD`) stay in that kit.
- **Failure reports**: every entry point of a build reports through `withBuildFailureReport`, which writes a `PackFailed` and a `BundledWorkspaceMissing` as their message alone.
- **The lock**: the build lock (`build-lock*.ts`, model-checked in `tooling/models/BuildLock.tla`) is the one every kit's `pretest` step and global setup take around the build they start, and so is every kit's build, whose `tooling/pack/build.ts` runs under `underBuildLock` (`buildBundle` for release-kit and workspace-checks, `buildInStaging` with its own steps for harness-kit), staged and checked before the swap (`HeldLockCheck`), so a direct `npm run build` takes the lock too; the `test:models` task runs its model checks, which `npm run test` leaves out.
- **No `max-params` escape**: a function with more than three parameters takes an options object (`BundleCheck`, `BuildSteps`, `BuildCommand`).
