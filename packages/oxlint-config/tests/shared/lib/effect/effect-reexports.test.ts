import { assert, describe, it } from '@effect/vitest';

import { effectSpecifier } from '#src/shared/lib/effect/effect-reexports.ts';

describe('effectSpecifier', () => {
  it.each([
    {
      expected: 'effect',
      source: '@microeinhundert/kit/effect',
    },
    {
      expected: 'effect/cli',
      source: '@microeinhundert/kit/effect/cli',
    },
    {
      expected: 'effect/encoding',
      source: '@microeinhundert/kit/effect/encoding',
    },
    {
      expected: '@effect/platform-node',
      source: '@microeinhundert/kit/effect/platform-node',
    },
  ])('reads the kit re-export $source as $expected', ({ expected, source }) => {
    assert.strictEqual(effectSpecifier(source), expected);
  });

  it.each([
    {
      source: 'effect',
    },
    {
      source: 'effect/Effect',
    },
    {
      source: '@microeinhundert/kit',
    },
    {
      source: '@microeinhundert/kit/effects',
    },
    {
      source: '@microeinhundert/kit/shared/effect',
    },
    {
      source: '@acme/kit/effect',
    },
    {
      source: 'vitest',
    },
  ])('leaves $source as it is written', ({ source }) => {
    assert.strictEqual(effectSpecifier(source), source);
  });
});
