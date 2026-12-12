# git: agent instructions

Adds to the root `AGENTS.md`.

- **Layering**: the package is tagged `library` in Turborepo's boundaries, depends on `effect` and `@microeinhundert/effect-kit` (`runBoundedProcess`) and names no project.
- **Never a runtime dependency**: a published package lists it as a devDependency and bundles it into its `dist/`, code and declarations (`vp pack` bundles a devDependency without an option of its own; `deps.onlyImport` of the build fails it where it would import the package).
- **Deadlines**: every read takes its deadline from the caller and has no default, since a status of a cold checkout and a read of the config file differ by orders of magnitude.
- **Failures**: `GitFailed` carries a `reason` that is effect-kit's process failures or `GitRefused`; a caller words its own failure by matching it in one place. Retries stay with the caller.
