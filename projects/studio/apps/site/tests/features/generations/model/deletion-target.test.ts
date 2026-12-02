import { assert, describe, it } from '@effect/vitest';
import { Option, Tuple } from 'effect';

import { deletionExit, type DeletionOutcome, generationDeletion, groupDeletion } from '#src/features/generations/model/deletion-target.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { generationRef } from '#tests/helpers/addresses.ts';

/**
 * Deleting a two-image group.
 */
const GROUP = groupDeletion({
  count: 2,
  draftId: DraftIdSchema.make('draft'),
  requestId: RequestIdSchema.make('group'),
});

/**
 * Deleting a single generation.
 */
const GENERATION = generationDeletion({
  draftId: DraftIdSchema.make('draft'),
  requestId: RequestIdSchema.make('job'),
});

/**
 * What deleting a generation answers when it leaves its group with other images.
 */
const KEPT_GROUP: DeletionOutcome = {};

/**
 * What deleting a group's last image answers: the group deleted with it.
 */
const EMPTIED_GROUP: DeletionOutcome = {
  emptiedGroup: generationRef('draft', 'group'),
};

describe('Deletion targets', () => {
  it.each(
    Tuple.make(
      {
        case: 'a group from the library',
        exit: Option.none(),
        outcome: KEPT_GROUP,
        page: 'library',
        target: GROUP,
      },
      {
        case: 'a group from its page',
        exit: Option.some('groups'),
        outcome: KEPT_GROUP,
        page: 'group',
        target: GROUP,
      },
      {
        case: 'an image of a group that keeps others',
        exit: Option.none(),
        outcome: KEPT_GROUP,
        page: 'group',
        target: GENERATION,
      },
      {
        case: 'the last image of a group',
        exit: Option.some('groups'),
        outcome: EMPTIED_GROUP,
        page: 'group',
        target: GENERATION,
      },
      {
        case: 'an image from its result page',
        exit: Option.some('library'),
        outcome: KEPT_GROUP,
        page: 'result',
        target: GENERATION,
      },
    ),
  )('after deleting $case, the $page page goes to $exit', ({ exit, outcome, page, target }) => {
    assert.deepStrictEqual(deletionExit(target, page, outcome), exit);
  });
});
