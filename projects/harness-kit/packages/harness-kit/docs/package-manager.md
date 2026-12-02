# Package manager

Part of the [`@microeinhundert/harness-kit` documentation](../README.md); paths are relative to the package, `projects/harness-kit/packages/harness-kit/`.

**In short:** the kit names the project's package manager (npm, pnpm or bun) from the configuration, the `packageManager` field or the lockfiles. From it follow the install command, the program runner and the folders packages are installed into.

## The kit names the project's package manager

harness-kit runs under npm, pnpm and bun (yarn is known only to the command Policy's `package-manager` preset). `projectPackageManager(folder)` names the project's: the configuration's `packageManager` (`npm`, `pnpm` or `bun`; the nearest file of the `extend` chain that sets it, provided to the Policies as the reference `PackageManagerChoice`), else the `packageManager` field (`pnpm@9.12.0`) or the lockfiles (`package-lock.json`, `pnpm-lock.yaml`, `bun.lock`, `bun.lockb`, `yarn.lock`) of the nearest folder up from `folder` that has either, else npm. Lockfiles of several managers fail with `PackageManagerConflict`, and yarn (field or lockfile) with `PackageManagerUnsupported`, each naming the files and the fix.

The answer (`ProjectPackageManager`) carries the install command (`npm ci`, `pnpm install --frozen-lockfile`, `bun install --frozen-lockfile`), the program runner (`npx`, `pnpm exec`, `bunx`), the module folders a package is installed into (`modulePaths`), whether every workspace is linked into the root, and the store prune of a hard-linking manager.

Only the built-in rules and the `settings` commands ask for it, which load on demand already, so they import the detection directly and a hook call that never asks loads none of it; each folder is detected once per process (`DetectionCache`), which is once per hook call, its failure included. Tests run it on fixture checkouts per manager (a lockfile, a `packageManager` field, pnpm's `node_modules/.pnpm/node_modules` links), never on a real install.

## Where it lives

Paths are relative to `projects/harness-kit/packages/harness-kit/`.

| What                       | Where                           |
| -------------------------- | ------------------------------- |
| Naming the package manager | `src/features/package-manager/` |

### Files named on this page

| Symbol                          | File                                                             |
| ------------------------------- | ---------------------------------------------------------------- |
| `projectPackageManager(folder)` | `src/features/package-manager/lib/project-package-manager.ts`    |
| `PackageManagerUnsupported`     | `src/features/package-manager/model/package-manager-failures.ts` |
| `ProjectPackageManager`         | `src/features/package-manager/model/package-manager-layout.ts`   |
| its tests                       | `tests/app/cli.import-graph.test.ts`                             |
| its tests                       | `tests/helpers/package-manager-checkouts.ts`                     |
