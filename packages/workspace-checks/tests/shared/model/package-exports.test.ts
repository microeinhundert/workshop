import { assert, describe, it } from '@effect/vitest';

import { packageExports } from '#src/shared/model/package-exports.ts';

describe('package exports', () => {
  it('reads a string as the target of the package itself, and no exports field as no exports', () => {
    assert.deepStrictEqual(packageExports('./src/app/kit.ts'), [
      {
        conditions: [],
        subpath: '.',
        target: './src/app/kit.ts',
      },
    ]);
    assert.deepStrictEqual(packageExports(undefined), []);
  });

  it('reads an object of conditions as the targets of the package itself, each with the conditions that lead to it', () => {
    assert.deepStrictEqual(
      packageExports({
        browser: './src/app/kit-browser.ts',
        default: './src/app/kit.ts',
      }),
      [
        {
          conditions: ['browser'],
          subpath: '.',
          target: './src/app/kit-browser.ts',
        },
        {
          conditions: ['default'],
          subpath: '.',
          target: './src/app/kit.ts',
        },
      ],
    );
  });

  it('reads every subpath, its nested conditions and its fallbacks, and leaves out the targets that exclude a subpath', () => {
    assert.deepStrictEqual(
      packageExports({
        './internal/*': null,
        './plugin': './src/app/plugin.ts',
        './testing': {
          node: {
            types: './dist/testing.d.mts',
          },
        },
        './vite': ['./src/app/vite.ts', './src/app/vite-fallback.ts'],
      }),
      [
        {
          conditions: [],
          subpath: './plugin',
          target: './src/app/plugin.ts',
        },
        {
          conditions: ['node', 'types'],
          subpath: './testing',
          target: './dist/testing.d.mts',
        },
        {
          conditions: [],
          subpath: './vite',
          target: './src/app/vite.ts',
        },
        {
          conditions: [],
          subpath: './vite',
          target: './src/app/vite-fallback.ts',
        },
      ],
    );
  });
});
