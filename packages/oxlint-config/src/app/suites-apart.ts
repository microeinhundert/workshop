import { Array, Tuple } from 'effect';

/**
 * The kinds of suites that run apart from the usual run of a package, each by the one name that its files, its script
 * and its configuration share: `<module>.<name>.test.ts`, `npm run test:<name>` and `<name>.config.ts`, beside the
 * package's `vite.config.ts` and built with `suitesApart`. `npm test` and `npm run test:coverage` leave them out.
 *
 * - `every-page` drives a browser over every page of a docs site, for minutes.
 * - `live` asks the live services, which no other run reaches: a person starts it.
 * - `model-checks` runs `everystate` on the TLA+ models, for up to minutes.
 */
export const SUITES_APART = Tuple.make('every-page', 'live', 'model-checks');

/**
 * The name of a kind of suites that runs apart.
 */
export type SuitesApart = (typeof SUITES_APART)[number];

/**
 * The files of a kind of suites that runs apart, as a glob from the package's folder.
 */
export const suiteFiles = (name: SuitesApart) => {
  return `tests/**/*.${name}.test.ts`;
};

/**
 * The files of every kind of suites that runs apart.
 */
export const SUITE_FILES_APART: readonly string[] = Array.map(SUITES_APART, suiteFiles);

/**
 * The flag that names the configuration of a kind of suites
 * that runs apart, without which Vitest finds none of its files.
 */
export const configFlag = (name: SuitesApart) => {
  return `--config ${name}.config.ts`;
};
