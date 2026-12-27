import { assert, describe, it } from '@effect/vitest';

import { unknownPackages } from '#src/features/lint-runs/lib/lint-fix-request.ts';

/**
 * The names of the linted packages a request is read against.
 */
const PACKAGES = ['@microeinhundert/site', '@microeinhundert/ui'];

describe('the packages a lint:fix command line names', () => {
  it('finds no unknown name when every one is a package name, or none is given', () => {
    assert.deepStrictEqual(unknownPackages(['@microeinhundert/ui'], PACKAGES), []);
    assert.deepStrictEqual(unknownPackages([], PACKAGES), []);
  });

  it('names an argument that is no package name, such as a folder name, instead of fixing nothing', () => {
    assert.deepStrictEqual(unknownPackages(['ui', '@microeinhundert/site', 'packages/ui'], PACKAGES), ['ui', 'packages/ui']);
  });
});
