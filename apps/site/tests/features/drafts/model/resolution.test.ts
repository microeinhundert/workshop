import { assert, describe, it } from '@effect/vitest';
import { Array, Schema } from 'effect';

import { ResolutionSchema } from '#src/features/drafts/model/resolution.ts';

/**
 * Whether a value is a resolution class the provider supports.
 */
const isResolution = Schema.is(ResolutionSchema);

describe('Resolution classes', () => {
  it.each([
    {
      resolution: '8k',
    },
    {
      resolution: '',
    },
    {
      resolution: '4K',
    },
    {
      resolution: '2048x2048',
    },
  ])('rejects the unsupported class $resolution', ({ resolution }) => {
    assert.isFalse(isResolution(resolution));
  });

  it.prop(
    'accepts no value outside the provider classes',
    {
      value: Schema.Union([Schema.String, Schema.Finite, Schema.Boolean, Schema.Null]),
    },
    ({ value }) => {
      return isResolution(value) === Array.contains(ResolutionSchema.literals, value);
    },
  );
});
