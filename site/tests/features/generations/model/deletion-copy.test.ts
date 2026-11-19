import { describe, expect, it } from 'vite-plus/test';

import { deletionChoices, deletionDescription, deletionTitle } from '@/features/generations/model/deletion-copy';
import { generationDeletion, groupDeletion } from '@/features/generations/model/deletion-target';
import { IdentifierSchema } from '@/shared/model/identity';

describe('Deletion copy', () => {
  it('names the group size and explains what deleting a group leaves alone', () => {
    const target = groupDeletion({ count: 4, draft_id: IdentifierSchema.make('draft'), request_id: IdentifierSchema.make('group') });

    expect([deletionTitle(target), deletionChoices(target), deletionDescription(target)]).toStrictEqual([
      'Delete this 4-image group?',
      { confirm: 'Delete group', keep: 'Keep group' },
      expect.stringContaining('Running BFL jobs are not cancelled or refunded.'),
    ]);
  });

  it('explains what deleting a single generation leaves alone', () => {
    const target = generationDeletion({ draft_id: IdentifierSchema.make('draft'), request_id: IdentifierSchema.make('job') });

    expect([deletionTitle(target), deletionChoices(target), deletionDescription(target)]).toStrictEqual([
      'Delete this generation?',
      { confirm: 'Delete generation', keep: 'Keep generation' },
      expect.stringContaining('does not cancel a BFL job or refund its charge'),
    ]);
  });
});
