import { assert, describe, it } from '@effect/vitest';

import { isListedRecord } from '#src/features/generations/model/generation-record.ts';
import { GenerationStatusSchema } from '#src/features/generations/model/generation-status.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { CREATED, emptyGroup, generation } from '#tests/helpers/generation-records.ts';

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
      created: CREATED,
      draftId: DraftIdSchema.make('draft'),
      groupId: RequestIdSchema.make('group'),
      origin: 'repeat',
      repeatOf: RequestIdSchema.make('request'),
      requestId: RequestIdSchema.make('repeat'),
      resolution: '2k',
      status: 'Ready',
    });

    assert.isFalse(isListedRecord(member));
  });

  it('lists a live group', () => {
    assert.isTrue(isListedRecord(emptyGroup()));
  });

  it('hides a deleted group', () => {
    const deleted = emptyGroup().delete(CREATED);

    assert.isFalse(isListedRecord(deleted));
  });
});
