import { assert, describe, it } from '@effect/vitest';

import { CREATED, generation } from '#tests/helpers/generation-records.ts';
import { Generation } from '@/features/generations/model/generation';
import { GenerationGroup } from '@/features/generations/model/generation-group';
import { isListedRecord } from '@/features/generations/model/generation-record';
import { GenerationStatusSchema } from '@/features/generations/model/generation-status';
import { IdentifierSchema } from '@/shared/model/identifiers';

/**
 * A queued group of one member.
 */
const group = () => {
  return GenerationGroup.make({ created: CREATED, draftId: IdentifierSchema.make('draft'), members: [IdentifierSchema.make('bgi_0')], requestId: IdentifierSchema.make('group'), resolution: '2k', status: 'Queued' });
};

describe('Record listings', () => {
  it.prop('lists an individual generation unless it is deleted', { status: GenerationStatusSchema }, ({ status }) => {
    return isListedRecord(generation(status)) === (status !== 'Deleted');
  });

  it('hides group members, which show through their group', () => {
    const member = Generation.make({
      batchId: IdentifierSchema.make('group'),
      batchIndex: 0,
      created: CREATED,
      draftId: IdentifierSchema.make('draft'),
      requestId: IdentifierSchema.make('bgi_0'),
      resolution: '2k',
      status: 'Ready',
    });

    assert.isFalse(isListedRecord(member));
  });

  it('lists a live group', () => {
    assert.isTrue(isListedRecord(group()));
  });

  it('hides a deleted group', () => {
    const deleted = group().delete(CREATED);

    assert.isFalse(isListedRecord(deleted));
  });
});
