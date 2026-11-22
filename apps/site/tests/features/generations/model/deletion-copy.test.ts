import { assert, describe, it } from '@effect/vitest';

import { deletionChoices, deletionDescription, deletionTitle } from '#src/features/generations/model/deletion-copy.ts';
import { generationDeletion, groupDeletion } from '#src/features/generations/model/deletion-target.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';

describe('Deletion copy', () => {
  it('names the group size and explains what deleting a group leaves alone', () => {
    const target = groupDeletion({
      count: 4,
      draftId: DraftIdSchema.make('draft'),
      requestId: RequestIdSchema.make('group'),
    });

    assert.strictEqual(deletionTitle(target), 'Delete this 4-image group?');
    assert.deepStrictEqual(deletionChoices(target), {
      confirm: 'Delete group',
      keep: 'Keep group',
    });
    assert.include(deletionDescription(target), 'Running BFL jobs are not cancelled or refunded.');
  });

  it('explains what deleting a single generation leaves alone', () => {
    const target = generationDeletion({
      draftId: DraftIdSchema.make('draft'),
      requestId: RequestIdSchema.make('job'),
    });

    assert.strictEqual(deletionTitle(target), 'Delete this generation?');
    assert.deepStrictEqual(deletionChoices(target), {
      confirm: 'Delete generation',
      keep: 'Keep generation',
    });
    assert.include(deletionDescription(target), 'does not cancel a BFL job or refund its charge');
  });
});
