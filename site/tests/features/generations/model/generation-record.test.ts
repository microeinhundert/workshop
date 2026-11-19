import { describe, it } from '@effect/vitest';
import { expect } from 'vite-plus/test';

import { CREATED, generation } from '#tests/helpers/generation-records.ts';
import { Generation } from '@/features/generations/model/generation';
import { GenerationGroup } from '@/features/generations/model/generation-group';
import { isListedRecord } from '@/features/generations/model/generation-record';
import { GenerationStatusSchema } from '@/features/generations/model/generation-status';
import { IdentifierSchema } from '@/shared/model/identity';

/**
 * A queued group of one member.
 */
const group = () => {
  return GenerationGroup.make({ created: CREATED, draft_id: IdentifierSchema.make('draft'), members: [IdentifierSchema.make('bgi_0')], request_id: IdentifierSchema.make('group'), resolution: '2k', status: 'Queued' });
};

describe('Record listings', () => {
  it.prop('lists an individual generation unless it is deleted', { status: GenerationStatusSchema }, ({ status }) => {
    return isListedRecord(generation(status)) === (status !== 'Deleted');
  });

  it('hides group members, which show through their group', () => {
    const member = Generation.make({
      batch_id: IdentifierSchema.make('group'),
      batch_index: 0,
      created: CREATED,
      draft_id: IdentifierSchema.make('draft'),
      request_id: IdentifierSchema.make('bgi_0'),
      resolution: '2k',
      status: 'Ready',
    });

    expect(isListedRecord(member)).toBe(false);
  });

  it('lists a live group', () => {
    expect(isListedRecord(group())).toBe(true);
  });

  it('hides a deleted group', () => {
    expect(isListedRecord(group().delete(CREATED))).toBe(false);
  });
});
