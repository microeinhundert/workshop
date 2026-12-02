import { assert, describe, it } from '@effect/vitest';

import { AddToGroup } from '#src/features/generations/ui/group-addition/group-addition.ts';
import { GENERATIONS_TAG } from '#src/shared/client/rpc/query-tags.ts';
import { RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { generationRef } from '#tests/helpers/addresses.ts';

describe('Group addition command', () => {
  it('queues each round of an addition, refreshing every query that shows generations and patching nothing', () => {
    const round = AddToGroup.make({
      ...generationRef('draft', 'group'),
      additionRequestId: RequestIdSchema.make('more'),
      count: 2,
    });

    assert.deepStrictEqual([round.invalidates, round.mode, round.optimistic], [[GENERATIONS_TAG], 'queue', []]);
  });
});
