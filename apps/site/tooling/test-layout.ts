import { Array, Option, String } from 'effect';

/**
 * A test file below `tests/`: its directory, the name of the module it tests and an optional aspect.
 */
const TEST_FILE = /^tests\/((?:[a-z0-9-]+\/)*)([a-z0-9-]+)(?:\.[a-z0-9-]+)?\.test\.tsx?$/u;

/**
 * Test directories whose tests mirror tooling and scripts instead of `src/`.
 */
const TOOLING_DIRECTORIES = ['tooling/', 'scripts/'];

/**
 * The project paths a module of the source tree may have, given its path without an extension.
 */
const moduleFiles = (modulePath: string) => {
  if (
    Array.some(TOOLING_DIRECTORIES, (directory) => {
      return String.startsWith(directory)(modulePath);
    })
  ) {
    return [`${modulePath}.ts`];
  }

  return [`src/${modulePath}.ts`, `src/${modulePath}.tsx`];
};

/**
 * The source files a test file mirrors, one of which must exist: `tests/<path>/<module>[.<aspect>].test.ts`
 * tests `src/<path>/<module>.ts(x)`, and `tests/tooling/<path>/<module>[.<aspect>].test.ts` tests
 * `tooling/<path>/<module>.ts`, and `tests/scripts/<module>.test.ts` tests `scripts/<module>.ts`. None when the path is not a test file.
 */
export const mirroredSources = (testPath: string): Option.Option<readonly string[]> => {
  return String.match(TEST_FILE)(testPath).pipe(
    Option.flatMap((match) => {
      return Option.all([Array.get(match, 1), Array.get(match, 2)]);
    }),
    Option.map(([directory, module]) => {
      return moduleFiles(`${directory}${module}`);
    }),
  );
};
