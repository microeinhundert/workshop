import { assert, describe, it } from '@effect/vitest';

import { isListedRecord } from '#src/features/generations/model/generation-record.ts';
import { GenerationStatusSchema } from '#src/features/generations/model/generation-status.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import { IdentifierSchema } from '#src/shared/model/identifiers.ts';
import { CREATED, generation, queuedGroup } from '#tests/helpers/generation-records.ts';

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
    assert.isTrue(isListedRecord(queuedGroup()));
  });

  it('hides a deleted group', () => {
    const deleted = queuedGroup().delete(CREATED);

    assert.isFalse(isListedRecord(deleted));
  });
});
