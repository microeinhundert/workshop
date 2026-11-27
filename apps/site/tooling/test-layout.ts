import { Array, Option, String } from 'effect';

/**
 * A test file below `tests/`: its directory, the name of the module it tests and an optional aspect.
 */
const TEST_FILE = /^tests\/((?:[a-z0-9-]+\/)*)([a-z0-9-]+)(?:\.[a-z0-9-]+)?\.test\.tsx?$/u;

/**
 * A test of an Effect UI primitive of `@studio/ui`, colocated with it below `src/primitives/`: its directory and the
 * name of the module it tests.
 */
const COLOCATED_TEST_FILE = /^(src\/primitives\/(?:[a-z0-9-]+\/)*)([a-z0-9-]+)\.test\.ts$/u;

/**
 * Test directories whose tests mirror the Node.js tooling at the same path instead of `src/`: `tooling/` and the
 * command-line `scripts/`.
 */
const TOOLING_DIRECTORIES = ['scripts/', 'tooling/'];

/**
 * Whether a module path lies in one of the Node.js tooling directories.
 */
const isToolingModule = (modulePath: string) => {
  return Array.some(TOOLING_DIRECTORIES, (directory) => {
    return String.startsWith(directory)(modulePath);
  });
};

/**
 * The project paths a module of the source tree may have, given its path without an extension.
 */
const moduleFiles = (modulePath: string) => {
  if (isToolingModule(modulePath)) {
    return [`${modulePath}.ts`];
  }

  return [`src/${modulePath}.ts`, `src/${modulePath}.tsx`];
};

/**
 * The directory and module name a test path names, read with one of the test-file patterns.
 */
const testedModule = (pattern: RegExp, testPath: string) => {
  return String.match(pattern)(testPath).pipe(
    Option.flatMap((match) => {
      return Option.all([Array.get(match, 1), Array.get(match, 2)]);
    }),
  );
};

/**
 * The source file a colocated test sits next to: `src/<path>/<module>.test.ts` tests `src/<path>/<module>.ts`.
 */
const colocatedSources = (testPath: string) => {
  return Option.map(testedModule(COLOCATED_TEST_FILE, testPath), ([directory, module]) => {
    return [`${directory}${module}.ts`];
  });
};

/**
 * The source files a test file mirrors, one of which must exist: `tests/<path>/<module>[.<aspect>].test.ts`
 * tests `src/<path>/<module>.ts(x)`, `tests/tooling/<path>/<module>[.<aspect>].test.ts` tests
 * `tooling/<path>/<module>.ts`, `tests/scripts/<path>/<module>[.<aspect>].test.ts` tests `scripts/<path>/<module>.ts`
 * and a colocated `src/primitives/<path>/<module>.test.ts` tests the `<module>.ts` beside it. None when the path is not a test file.
 */
export const mirroredSources = (testPath: string): Option.Option<readonly string[]> => {
  return testedModule(TEST_FILE, testPath).pipe(
    Option.map(([directory, module]) => {
      return moduleFiles(String.concat(directory, module));
    }),
    Option.orElse(() => {
      return colocatedSources(testPath);
    }),
  );
};
