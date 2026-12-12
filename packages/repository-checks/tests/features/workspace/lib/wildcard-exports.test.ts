import { assert, describe, it } from '@effect/vitest';

import { wildcardExports } from '#src/features/workspace/lib/wildcard-exports.ts';

describe('wildcard exports', () => {
  it('names every subpath and every target of an exports map that holds a wildcard, in the order the map lists them', () => {
    const found = wildcardExports({
      '.': './src/app/kit.ts',
      './*': {
        default: './src/*',
        types: './src/*.d.ts',
      },
      './styles/*.css': ['./src/styles/*.css', null],
    });

    assert.deepStrictEqual(found, ['./*', './src/*', './src/*.d.ts', './styles/*.css', './src/styles/*.css']);
  });

  it('finds nothing in a barrel with conditions and named entries', () => {
    const found = wildcardExports({
      '.': {
        browser: './src/app/kit-browser.ts',
        default: './src/app/kit.ts',
      },
      './server': './src/app/kit-server.ts',
    });

    assert.deepStrictEqual(found, []);
  });

  it('finds nothing in an exports map that is one target', () => {
    assert.deepStrictEqual(wildcardExports('./src/app/kit.ts'), []);
  });

  it('finds nothing where a package has no exports map', () => {
    assert.deepStrictEqual(wildcardExports(undefined), []);
  });
});
