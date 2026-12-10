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
 * The test directory of the tests of files that are no module (a stylesheet, a document): there is no module to mirror,
 * so a test file there names no source and is not checked.
 */
const FILES_DIRECTORY = 'tests/files/';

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
 * The source files a test file mirrors, one of which must exist: `tests/<path>/<module>[.<aspect>].test.ts` tests
 * `src/<path>/<module>.ts`, `tests/tooling/<path>/<module>[.<aspect>].test.ts` tests `tooling/<path>/<module>.ts`,
 * `tests/scripts/<path>/<module>[.<aspect>].test.ts` tests `scripts/<path>/<module>.ts` and
 * `tests/helpers/<path>/<module>[.<aspect>].test.ts` tests the helper `tests/helpers/<path>/<module>.ts`. None when the
 * path is not a test file, or is one below `tests/files/`, which tests files that are no module.
 */
export const mirroredSources = (testPath: string): Option.Option<readonly string[]> => {
  if (pipe(testPath, String.startsWith(FILES_DIRECTORY))) {
    return Option.none();
  }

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
