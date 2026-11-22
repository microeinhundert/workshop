import { assert, describe, it } from '@effect/vitest';

import { generationDeletion, groupDeletion, leavesPage } from '#src/features/generations/model/deletion-target.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * Deleting a two-image group.
 */
const GROUP = groupDeletion({
  count: 2,
  draftId: DraftIdSchema.make('draft'),
  requestId: RequestIdSchema.make('group'),
});

/**
 * Deleting a single generation.
 */
const GENERATION = generationDeletion({
  draftId: DraftIdSchema.make('draft'),
  requestId: RequestIdSchema.make('job'),
});

describe('Deletion targets', () => {
  it.each([
    {
      leaves: false,
      page: 'gallery',
      target: GROUP,
    },
    {
      leaves: true,
      page: 'group',
      target: GROUP,
    },
    {
      leaves: false,
      page: 'group',
      target: GENERATION,
    },
  ] as const)('leaves the $page page after deleting a $target._tag: $leaves', ({ leaves, page, target }) => {
    assert.strictEqual(leavesPage(target, page), leaves);
  });
});
