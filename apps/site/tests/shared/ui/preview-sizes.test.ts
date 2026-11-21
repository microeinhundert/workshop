import { assert, describe, it } from '@effect/vitest';
import { Array, Record, Schema, String } from 'effect';

import { type PreviewLayout, previewSizes } from '#src/shared/ui/preview-sizes.ts';

import breakpoints from '@studio/ui/styles/breakpoints.module.css';

/**
 * Native image edge lengths a result can have.
 */
const Edge = Schema.Int.check(
  Schema.isBetween({
    maximum: 4096,
    minimum: 64,
  }),
);

/**
 * The viewport-width media conditions a `sizes` attribute names.
 */
const mediaConditions = (sizes: string) => {
  return Array.map(Array.fromIterable(String.matchAll(/\((?:max|min)-width: [^)]+\)/gu)(sizes)), ([condition]) => {
    return condition;
  });
};

describe('Preview sizes', () => {
  it.each<PreviewLayout>([
    {
      variant: 'gallery',
    },
    {
      variant: 'detail',
    },
    {
      height: 1024,
      variant: 'result',
      width: 768,
    },
  ])('switches the $variant layout only at named breakpoints', (layout) => {
    const conditions = mediaConditions(previewSizes(layout));

    assert.isNotEmpty(conditions);
    assert.deepStrictEqual(Array.difference(conditions, Record.values(breakpoints)), []);
  });

  it.prop(
    'caps a result preview at every breakpoint by the image native width',
    {
      height: Edge,
      width: Edge,
    },
    ({ height, width }) => {
      const candidates = String.split(
        previewSizes({
          height,
          variant: 'result',
          width,
        }),
        /, (?=\(max-width|min\()/u,
      );

      assert.lengthOf(candidates, 3);
      assert.isTrue(Array.every(candidates, String.endsWith(`, ${width}px)`)));
    },
  );
});
