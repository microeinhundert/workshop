import { assert, describe, it } from '@effect/vitest';
import { Schema } from 'effect';

import { CaptureName } from '#src/features/captures/model/capture-name.ts';

/**
 * Whether a text is a capture name.
 */
const isCaptureName = Schema.is(CaptureName);

describe('Capture name', () => {
  it.each([
    {
      name: 'front',
    },
    {
      name: 'front-row_2560.v2',
    },
  ])('accepts $name', ({ name }) => {
    assert.isTrue(isCaptureName(name));
  });

  it.each([
    {
      name: '',
    },
    {
      name: '../Config/DefaultEngine',
    },
    {
      name: 'front row',
    },
    {
      name: 'front/row',
    },
  ])('refuses "$name", which the engine would write under another name', ({ name }) => {
    assert.isFalse(isCaptureName(name));
  });
});
