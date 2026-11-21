import { assert, describe, it } from '@effect/vitest';

import { GenerationGroup } from '#src/features/generations/model/generation-group.ts';
import { isListedRecord } from '#src/features/generations/model/generation-record.ts';
import { GenerationStatusSchema } from '#src/features/generations/model/generation-status.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import { IdentifierSchema } from '#src/shared/model/identifiers.ts';
import { CREATED, generation } from '#tests/helpers/generation-records.ts';

/**
 * A queued group of one member.
 */
const group = () => {
  return GenerationGroup.make({
    created: CREATED,
    draftId: IdentifierSchema.make('draft'),
    members: [IdentifierSchema.make('bgi_0')],
    requestId: IdentifierSchema.make('group'),
    resolution: '2k',
    status: 'Queued',
  });
};

describe('Record listings', () => {
  it.prop(
    'lists an individual generation unless it is deleted',
    {
      status: GenerationStatusSchema,
    },
    ({ status }) => {
      return isListedRecord(generation(status)) === (status !== 'Deleted');
    },
  );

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
