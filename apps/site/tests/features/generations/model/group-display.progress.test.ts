import { assert, describe, it } from '@effect/vitest';

import { groupProgressText, groupSummary } from '#src/features/generations/model/group-display.ts';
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
      text: '1 image · 1 ready · 2k resolution',
    },
    {
      state: group(),
      text: '4 images · 4 ready · 2k resolution',
    },
  ])('summarizes a group as $text', ({ state, text }) => {
    assert.strictEqual(groupSummary(state), text);
  });

  it.each([
    {
      case: 'a single queued submission',
      state: group({
        counts: counts({
          queued: 1,
        }),
        submissionRemaining: true,
      }),
      text: '1 image is queued. Continue your ChatGPT conversation to submit the remaining items.',
    },
    {
      case: 'queued submissions first',
      state: group({
        counts: counts({
          queued: 2,
          unknown: 1,
        }),
        pollErrors: [
          {
            index: 0,
            message: 'timeout',
          },
        ],
        submissionRemaining: true,
      }),
      text: '2 images are queued. Continue your ChatGPT conversation to submit the remaining items.',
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
      text: 'Some status checks could not complete. Saved images remain available; checking again…',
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
      text: '1 of 4 ready. Updating automatically…',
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
      text: 'Some submissions need attention. Their outcome is uncertain; do not submit them again.',
    },
    {
      case: 'failures before deletion',
      state: group({
        counts: counts({
          failed: 1,
          ready: 3,
        }),
      }),
      text: '3 ready · 1 unsuccessful. No failed items are retried automatically.',
    },
    {
      case: 'a fully deleted group',
      state: group({
        counts: counts({
          deleted: 4,
        }),
      }),
      text: 'All images in this group have been deleted.',
    },
    {
      case: 'a ready group',
      state: group(),
      text: 'Your group is ready.',
    },
  ])('reports the progress of $case', ({ state, text }) => {
    assert.strictEqual(groupProgressText(state), text);
  });
});
