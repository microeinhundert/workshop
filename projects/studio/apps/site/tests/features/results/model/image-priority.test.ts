import { assert, describe, it } from '@effect/vitest';
import { Tuple } from 'effect';

import { coverPriority, slidePriority, tilePriority } from '#src/features/results/model/image-priority.ts';

describe('Image priority', () => {
  it.each(
    Tuple.make(
      {
        index: 0,
        priority: 'visible',
      },
      {
        index: 23,
        priority: 'visible',
      },
      {
        index: 24,
        priority: 'deferred',
      },
    ),
  )('wants the tile at position $index as $priority', ({ index, priority }) => {
    assert.strictEqual(tilePriority(index), priority);
  });

  it.each(
    Tuple.make(
      {
        index: 4,
        priority: 'main',
      },
      {
        index: 3,
        priority: 'visible',
      },
      {
        index: 5,
        priority: 'visible',
      },
      {
        index: 7,
        priority: 'deferred',
      },
    ),
  )('wants the slide at position $index as $priority while the viewer shows position 4', ({ index, priority }) => {
    assert.strictEqual(slidePriority(index, 4), priority);
  });

  it.each(
    Tuple.make(
      {
        index: 0,
        priority: 'main',
      },
      {
        index: 3,
        priority: 'visible',
      },
    ),
  )('wants the cover image at position $index as $priority', ({ index, priority }) => {
    assert.strictEqual(coverPriority(index), priority);
  });
});
