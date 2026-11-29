import { assert, describe, it } from '@effect/vitest';

import { GroupStatus } from '#src/features/generations/client/group-queries.ts';
import { GroupProgress } from '#src/features/generations/client/progress-queries.ts';
import { DeleteGroup, RefreshGroup } from '#src/features/results/pages/group-page/group-page.ts';
import { GENERATIONS_TAG } from '#src/shared/rpc/client/query-tags.ts';
import { generationRef } from '#tests/helpers/addresses.ts';

/**
 * The group the commands address.
 */
const ADDRESS = generationRef('draft', 'group');

describe('Group page commands', () => {
  it('queues the deletion of a group, refreshing every query that shows generations and patching nothing', () => {
    const deletion = DeleteGroup.make(ADDRESS);

    assert.deepStrictEqual([deletion.invalidates, deletion.mode, deletion.optimistic], [[GENERATIONS_TAG], 'queue', []]);
  });

  it('refreshes the saved group and its progress at the address', () => {
    assert.deepStrictEqual(RefreshGroup.make(ADDRESS).invalidates, [GroupStatus.entry(ADDRESS), GroupProgress.entry(ADDRESS)]);
  });
});
