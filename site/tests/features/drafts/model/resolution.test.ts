import { describe, it } from '@effect/vitest';
import { Array, Schema } from 'effect';
import { expect } from 'vite-plus/test';

import { RESOLUTIONS, ResolutionSchema } from '@/features/drafts/model/resolution';

/**
 * Whether a value is a resolution class the provider supports.
 */
const isResolution = Schema.is(ResolutionSchema);

describe('Resolution classes', () => {
  it.each(['8k', '', '4K', '2048x2048'])('rejects the unsupported class %j', (resolution) => {
    expect(isResolution(resolution)).toBe(false);
  });

  it.prop('accepts no value outside the provider classes', { value: Schema.Union([Schema.String, Schema.Finite, Schema.Boolean, Schema.Null]) }, ({ value }) => {
    return isResolution(value) === Array.contains(RESOLUTIONS, value);
  });
});
