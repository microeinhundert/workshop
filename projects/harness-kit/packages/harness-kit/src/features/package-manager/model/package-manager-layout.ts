import { Array, type Option, pipe, Schema, String } from 'effect';

/**
 * The package managers the kit runs under: npm, pnpm and bun. Yarn
 * is read from a lockfile or a manifest only to be refused by name.
 */
export const SupportedPackageManagerSchema = Schema.Literals(['bun', 'npm', 'pnpm']).annotate({
  description: "The project's package manager, in place of the one the kit detects from the `packageManager` field of `package.json` and the lockfiles.",
});

/**
 * A package manager the kit runs under.
 */
export type SupportedPackageManager = typeof SupportedPackageManagerSchema.Type;

/**
 * The project's package manager and what follows from it.
 */
export interface ProjectPackageManager {
  /**
   * The command that runs an installed package's program (`npx`, `pnpm exec`, `bunx`).
   */
  readonly exec: string;
  /**
   * The command that installs the lockfile as it is (`npm ci`,
   * `pnpm install --frozen-lockfile`, `bun install --frozen-lockfile`).
   */
  readonly install: string;
  /**
   * Whether an install links every workspace package into the checkout's `node_modules` (npm); pnpm and bun's isolated
   * installs link one only into the packages that depend on it.
   */
  readonly linksEveryWorkspace: boolean;
  /**
   * The folders, relative to a checkout, a package is installed into, nearest first: `node_modules`, and for pnpm also
   * `node_modules/.pnpm/node_modules`, where it links every package it hoists out of sight.
   */
  readonly moduleFolders: readonly [string, ...string[]];
  /**
   * The manager.
   */
  readonly name: SupportedPackageManager;
  /**
   * Whether its install records what it installed in `node_modules/.package-lock.json`, in the format of its lockfile
   * `package-lock.json` (npm), which a session start compares with the lockfile to tell a stale install.
   */
  readonly recordsInstall: boolean;
  /**
   * The option of its install that names the folder to install (`--prefix`, `--dir`, `--cwd`),
   * so the install names the project root and does the same from any folder: npm's bare `npm ci`
   * in a workspace folder installs that workspace alone, which drops what it does not need, the
   * kit's link included, while a `--prefix` keeps npm from looking for the workspace (#1871).
   */
  readonly rootOption: string;
  /**
   * For a manager that hard-links packages from a store of its own (pnpm, bun), the command that frees what no install
   * uses any more, since removing a `node_modules` alone frees little.
   */
  readonly storePrune: Option.Option<string>;
}

/**
 * The folder every manager installs a checkout's packages into.
 */
const MODULES = 'node_modules/';

/**
 * Where an installed path may be under the manager's layout, nearest first: a path below `node_modules/`
 * (`node_modules/.bin/prettier`, `node_modules/@acme/kit`) below each of its module folders; any other path as it is.
 */
export const modulePaths = (manager: ProjectPackageManager, file: string): readonly [string, ...string[]] => {
  if (!pipe(file, String.startsWith(MODULES))) {
    return [file];
  }

  const below = pipe(file, String.slice(MODULES.length));

  return Array.map(manager.moduleFolders, (folder) => {
    return `${folder}/${below}`;
  });
};
