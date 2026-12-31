# Repository structure

The structure checks of [`@microeinhundert/workspace-checks`](../../projects/workspace-checks/packages/workspace-checks/README.md) hold most of this and name what is wrong.

- **A package is shared** (the root `packages/`, `apps/docs/`, `apps/storybook/`) only when it is stack-level or used by at least two projects. A shared package is `@microeinhundert/<name>`, a project's `@microeinhundert/<project>-<name>` (its main package may be `@microeinhundert/<project>`). A project's own lint rules carry its name as their namespace.
- **After adding, moving or renaming a workspace**, run `npm install --package-lock-only --ignore-scripts`, since `npm ci` stops on a lockfile with the old folder. Then link it with `npm install --ignore-scripts --no-audit` at the root, which leaves the rest of `node_modules` in place, so other agents can keep reading it.
- **The boundary rule**: a project reaches another only through a package dependency its manifest declares; a shared package depends on no project's private package. Outside a project's folder its name appears only at a **consumption point**, listed with its reason in [`workspace-checks.config.ts`](../../workspace-checks.config.ts).
- **The `boundary`** in a workspace's `package.json` says what the workspace is, and so what it may depend on and what may depend on it, devDependencies included. The `workspace-boundaries` Check holds it and names what each may depend on:
  - `config`: what any workspace may depend on, the lint configuration included.
  - `library`: code that applications and tools share.
  - `tooling`: a command or a kit, which people, CI and builds run.
  - `app`: what a user runs.
  - `artifact`: what is built and shipped on its own and nothing depends on, such as a docs site or a plugin.
- **A new project**: the steps are in the root [`README.md`](../../README.md#adding-a-project).
