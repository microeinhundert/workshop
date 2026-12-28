# bundle-freshness: agent instructions

Adds to the root `AGENTS.md`.

- **Never in a bundle**: a kit takes the package for its `pretest` step, its global setup and its build, and the bundle it ships holds nothing of it.
- **Parameterised, with no kit's knowledge**: what a kit tells the guard is a `BundleConfig` (`src/shared/model/bundle-config.ts`: its bundled workspaces, its own sources, its entry, the variable that switches the build off and the advice its messages end with). Names of one kit (`<KIT>_TEST_NO_BUILD`) stay in that kit.
- **Failure reports**: every entry point of a build reports through `withBuildFailureReport`, which writes a `PackFailed` and a `BundledWorkspaceMissing` as their message alone.
- **The lock and the staged build**: before a change to either or to their model, read [The build lock and the staged build](docs/build-lock.md).
