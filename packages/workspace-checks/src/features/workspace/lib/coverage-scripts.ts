import type { Workspace } from '@microeinhundert/workspaces';
import { Array, Option, pipe, Predicate, Record, Result, String, Tuple } from 'effect';

/**
 * The one form a package's `test:coverage` script takes: environment assignments, the coverage switch among them, then
 * `vp test` with no argument of its own. The package's `vite.config.ts` turns the coverage on from `HOUSE_COVERAGE`, so
 * the arguments after `npm run test:coverage --` (`run`, files, `--run`) read as they would after `vp test`; a script
 * ending in a flag takes a trailing `run` as that flag's value or as a file filter instead.
 */
const OPEN_COVERAGE_SCRIPT = /^(?:\w+=\S+ )*HOUSE_COVERAGE=true (?:\w+=\S+ )*vp test$/u;

/**
 * The `test:coverage` scripts of the workspace, by package folder relative to the repository root
 * (`projects/atlas/apps/site`).
 */
type CoverageScripts = { readonly [folder in string]: string };

/**
 * Whether a `test:coverage` script has the one form that passes the arguments after it to `vp test` as they are.
 */
export const isOpenCoverageScript = (script: string): boolean => {
  return pipe(script, String.match(OPEN_COVERAGE_SCRIPT), Option.isSome);
};

/**
 * The scripts, by package folder, that do not have the open form.
 */
export const flagEndedCoverageScripts = (scripts: CoverageScripts): CoverageScripts => {
  return Record.filter(scripts, Predicate.not(isOpenCoverageScript));
};

/**
 * The `test:coverage` script of every workspace package that has one, by its folder relative to the repository root
 * (`projects/atlas/apps/site`), from the manifests the repository read.
 */
export const workspaceCoverageScripts = (workspaces: readonly Workspace[]): CoverageScripts => {
  const scripts = Array.filterMap(workspaces, ({ folder, manifest }) => {
    const script = manifest.scripts?.['test:coverage'];

    if (Predicate.isUndefined(script)) {
      return Result.failVoid;
    }

    return Result.succeed(Tuple.make(folder, script));
  });

  return Record.fromEntries(scripts);
};
