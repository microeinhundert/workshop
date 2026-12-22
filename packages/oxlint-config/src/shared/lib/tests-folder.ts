/**
 * A path inside a package's `tests/` folder.
 */
const TESTS_PATH = /(?:^|[\\/])tests[\\/]/u;

/**
 * Whether a linted file is in a package's `tests/` folder: a suite, a helper or a fixture.
 */
export const isInTestsFolder = (filename: string): boolean => {
  return TESTS_PATH.test(filename);
};
