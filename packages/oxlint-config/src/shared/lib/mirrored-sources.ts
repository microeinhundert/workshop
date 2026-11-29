import { Array, Option, pipe, String } from 'effect';

/**
 * A test file below `tests/`: its directory, the name of the module it tests and an optional aspect.
 */
const TEST_FILE = /^tests\/((?:[a-z0-9-]+\/)*)([a-z0-9-]+)(?:\.[a-z0-9-]+)?\.test\.ts$/u;

/**
 * Test directories whose tests mirror the Node.js tooling at the same path instead of `src/`: `tooling/` and the
 * command-line `scripts/`.
 */
const TOOLING_DIRECTORIES = ['scripts/', 'tooling/'];

/**
 * The test directory of the helpers that tests share: a test of a helper sits beside it and mirrors it at the same path
 * below `tests/`.
 */
const HELPERS_DIRECTORY = 'helpers/';

/**
 * Whether a module path lies in one of the Node.js tooling directories.
 */
const isToolingModule = (modulePath: string) => {
  return Array.some(TOOLING_DIRECTORIES, (directory) => {
    return pipe(modulePath, String.startsWith(directory));
  });
};

/**
 * The project paths a module of the source tree may have, given its path without an extension.
 */
const moduleFiles = (modulePath: string) => {
  if (isToolingModule(modulePath)) {
    return [`${modulePath}.ts`];
  }

  if (pipe(modulePath, String.startsWith(HELPERS_DIRECTORY))) {
    return [`tests/${modulePath}.ts`];
  }

  return [`src/${modulePath}.ts`];
};

/**
 * The source files a test file mirrors, one of which must exist: `tests/<path>/<module>[.<aspect>].test.ts`
 * tests `src/<path>/<module>.ts`, `tests/tooling/<path>/<module>[.<aspect>].test.ts` tests
 * `tooling/<path>/<module>.ts`, `tests/scripts/<path>/<module>[.<aspect>].test.ts` tests `scripts/<path>/<module>.ts` and
 * `tests/helpers/<path>/<module>[.<aspect>].test.ts` tests the helper `tests/helpers/<path>/<module>.ts`.
 * None when the path is not a test file.
 */
export const mirroredSources = (testPath: string): Option.Option<readonly string[]> => {
  return pipe(
    testPath,
    String.match(TEST_FILE),
    Option.flatMap((match) => {
      return Option.all([Array.get(match, 1), Array.get(match, 2)]);
    }),
    Option.map(([directory, module]) => {
      return moduleFiles(String.concat(directory, module));
    }),
  );
};
