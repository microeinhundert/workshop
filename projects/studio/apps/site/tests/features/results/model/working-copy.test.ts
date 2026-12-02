import { assert, describe, it } from '@effect/vitest';
import { Function, Result, Tuple } from 'effect';

import { type PreviewRequest, requirePreviewSpec } from '#src/features/results/model/preview-spec.ts';
import { rendersFromWorkingCopy } from '#src/features/results/model/working-copy.ts';
import { PREVIEW_VERSION } from '#src/shared/lib/preview-images.ts';
import type { Dimensions } from '#src/shared/model/images.ts';

/**
 * Whether a preview of the given view and width of an original is rendered from the working copy.
 */
const fromWorkingCopy = (original: Dimensions, view: PreviewRequest['view'], width: number) => {
  return Result.match(
    requirePreviewSpec({
      version: PREVIEW_VERSION,
      view,
      width,
    }),
    {
      onFailure: Function.constFalse,
      onSuccess: (spec) => {
        return rendersFromWorkingCopy(original, spec);
      },
    },
  );
};

/**
 * A square original at the default resolution.
 */
const SQUARE: Dimensions = {
  height: 2048,
  width: 2048,
};

describe('Working copy', () => {
  it.each(
    Tuple.make(
      {
        expected: true,
        name: 'a tile of a large original',
        original: SQUARE,
        view: 'tile',
        width: 640,
      },
      {
        expected: true,
        name: 'a detail preview narrower than the working copy',
        original: SQUARE,
        view: 'detail',
        width: 960,
      },
      {
        expected: false,
        name: 'the working copy itself',
        original: SQUARE,
        view: 'detail',
        width: 1600,
      },
      {
        expected: false,
        name: 'a detail preview wider than the working copy',
        original: SQUARE,
        view: 'detail',
        width: 2048,
      },
      {
        expected: false,
        name: 'a preview of an original no wider than the working copy',
        original: {
          height: 1024,
          width: 1024,
        },
        view: 'tile',
        width: 320,
      },
      {
        expected: false,
        name: 'a tile the working copy of a very wide original is too low for',
        original: {
          height: 878,
          width: 2048,
        },
        view: 'tile',
        width: 640,
      },
      {
        expected: true,
        name: 'a narrow tile of a very wide original',
        original: {
          height: 878,
          width: 2048,
        },
        view: 'tile',
        width: 320,
      },
    ),
  )('renders $name from the working copy: $expected', ({ expected, original, view, width }) => {
    assert.strictEqual(fromWorkingCopy(original, view, width), expected);
  });
});
