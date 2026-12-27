import { assert, describe, it } from '@effect/vitest';

import { partsWithoutStories } from '#src/shared/model/parts-without-stories.ts';

describe('partsWithoutStories', () => {
  it('names a part whose folder holds no stories of its name', () => {
    assert.deepStrictEqual(partsWithoutStories(['button.tsx', 'button.stories.tsx', 'field.tsx', 'deep/field.stories.tsx']), ['field.tsx']);
  });

  it('asks for no stories of a module that draws nothing', () => {
    assert.deepStrictEqual(partsWithoutStories(['stage-light.webp', 'names.ts', 'button.tsx', 'button.stories.tsx']), []);
  });
});
