import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { groupNotice, groupSummary } from '#src/features/generations/model/group-display.ts';
import { counts, group } from '#tests/helpers/group-states.ts';

describe('Group progress display', () => {
  it.each([
    {
      state: group({
        count: 1,
        counts: counts({
          ready: 1,
        }),
      }),
      text: 'Mar 4, 2026 · 1 ready · 2k resolution',
    },
    {
      state: group(),
      text: 'Mar 4, 2026 · 4 ready · 2k resolution',
    },
  ])('summarizes a group as $text', ({ state, text }) => {
    assert.strictEqual(groupSummary(state), text);
  });

  it.each([
    {
      case: 'a group without images first',
      state: group({
        count: 0,
        counts: counts({}),
        pollErrors: [
          {
            index: 0,
            message: 'timeout',
          },
        ],
      }),
      text: Option.some('This group has no images yet.'),
    },
    {
      case: 'failed status checks next',
      state: group({
        pollErrors: [
          {
            index: 0,
            message: 'timeout',
          },
        ],
        polling: {
          continuePolling: true,
          retryAfterSeconds: 2,
        },
      }),
      text: Option.some('Some status checks failed. Checking again…'),
    },
    {
      case: 'active generation next',
      state: group({
        counts: counts({
          active: 3,
          ready: 1,
        }),
        pollErrors: [],
        polling: {
          continuePolling: true,
          retryAfterSeconds: 2,
        },
      }),
      text: Option.some('1 of 4 ready'),
    },
    {
      case: 'uncertain submissions before failures',
      state: group({
        counts: counts({
          failed: 1,
          ready: 2,
          unknown: 1,
        }),
      }),
      text: Option.some('Some submissions need attention. Their outcome is uncertain; do not submit them again.'),
    },
    {
      case: 'failures before deletion',
      state: group({
        counts: counts({
          failed: 1,
          ready: 3,
        }),
      }),
      text: Option.some('1 unsuccessful. Failed images are not retried automatically.'),
    },
    {
      case: 'a fully deleted group',
      state: group({
        counts: counts({
          deleted: 4,
        }),
      }),
      text: Option.some('All images in this group have been deleted.'),
    },
    {
      case: 'a ready group, which needs no note',
      state: group(),
      text: Option.none(),
    },
  ])('notes where the group stands for $case', ({ state, text }) => {
    assert.deepStrictEqual(groupNotice(state), text);
  });
});
