import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { recordRow } from '#src/features/generations/api/generation-rows.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
import { CREATED, emptyGroup, generation } from '#tests/helpers/generation-records.ts';

/**
 * A ready generation that belongs to group `group`, so it shows only through its group.
 */
const groupMember = () => {
  return Generation.make({
    created: CREATED,
    draftId: DraftIdSchema.make('draft'),
    groupId: RequestIdSchema.make('group'),
    requestId: RequestIdSchema.make('member'),
    resolution: '2k',
    status: 'Ready',
  });
};

describe('Generation rows', () => {
  it.effect('encodes a listed record as is_listed 1, the integer every SQLite driver binds', () => {
    return Effect.gen(function* () {
      const alone = yield* recordRow(OWNER, generation('Ready'));
      const group = yield* recordRow(OWNER, emptyGroup());

      assert.strictEqual(alone.isListed, 1);
      assert.strictEqual(group.isListed, 1);
    });
  });

  it.effect('encodes a group member as is_listed 0', () => {
    return Effect.gen(function* () {
      const member = yield* recordRow(OWNER, groupMember());

      assert.strictEqual(member.isListed, 0);
    });
  });
});
