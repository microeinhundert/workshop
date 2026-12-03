import { Array, type Option, pipe, Schema, String } from 'effect';

/**
 * The package managers the kit runs under: npm, pnpm and bun. Yarn is known only to the `package-manager` preset of the
 * command Policy, which refuses its commands.
 */
export const SupportedPackageManagerSchema = Schema.Literals(['bun', 'npm', 'pnpm']).annotate({
  description: "The project's package manager, in place of the one the kit detects from the `packageManager` field of `package.json` and the lockfiles.",
});

/**
 * A package manager the kit runs under.
 */
export type SupportedPackageManager = typeof SupportedPackageManagerSchema.Type;

/**
 * The project's package manager and what follows from it:
 *
 * - `name`: the manager.
 * - `install`: the command that installs the lockfile as it is (`npm ci`, `pnpm install --frozen-lockfile`, `bun install
 *   --frozen-lockfile`).
 * - `exec`: the command that runs an installed package's program (`npx`, `pnpm exec`, `bunx`).
 * - `moduleFolders`: the folders, relative to a checkout, a package is installed into, nearest first: `node_modules`,
 *   and for pnpm also `node_modules/.pnpm/node_modules`, where it links every package it hoists out of sight.
 * - `linksEveryWorkspace`: whether an install links every workspace package into the checkout's `node_modules` (npm);
 *   pnpm and bun's isolated installs link one only into the packages that depend on it.
 * - `storePrune`: for a manager that hard-links packages from a store of its own (pnpm, bun), the command that frees
 *   what no install uses any more, since removing a `node_modules` alone frees little.
 */
export interface ProjectPackageManager {
  readonly exec: string;
  readonly install: string;
  readonly linksEveryWorkspace: boolean;
  readonly moduleFolders: readonly [string, ...string[]];
  readonly name: SupportedPackageManager;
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
