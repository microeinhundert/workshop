import { pipe, String } from 'effect';

/**
 * A path inside a `tests/` folder, at the start of the path or after a separator.
 */
const TEST_FILE = /(?:^|\/)tests\//v;

/**
 * Whether a file is a test file: one under a `tests/` folder, in either path separator. The rules that exempt tests (a
 * test sends the messages its component sends and saves a record to arrange its case) ask here, so the exemption is
 * spelled once.
 */
export const isTestFile = (filename: string): boolean => {
  return TEST_FILE.test(pipe(filename, String.replaceAll('\\', '/')));
};
