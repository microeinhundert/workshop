import { describe, it } from '@effect/vitest';
import { Array, DateTime, Equal, Option, Order, Schema, String } from 'effect';
import { expect } from 'vite-plus/test';

import { deletionChoices, deletionDescription, deletionTitle, generationDeletion, groupDeletion, leavesPage } from '@/features/generations/model/deletion-target';
import { cardState, cardTitle, collectionNotice, deleteLabel, groupImageCount, groupProgress, newestFirst, promptPreview, viewLabel } from '@/features/generations/model/gallery-display';
import type { GenerationCardSchema, GroupCardSchema } from '@/features/generations/model/gallery-views';
import type { GenerationStatusSchema } from '@/features/generations/model/generation-status';

/**
 * Longest prompt excerpt a card shows.
 */
const PROMPT_PREVIEW_LENGTH = 180;

/**
 * Creation times of cards, in epoch milliseconds between 2001 and 2033.
 */
const CreatedMillis = Schema.Int.check(Schema.isBetween({ maximum: 2_000_000_000_000, minimum: 1_000_000_000_000 }));

/**
 * Prompts up to well past the preview length, blank or not.
 */
const Prompt = Schema.String.check(Schema.isMaxLength(400));

/**
 * A single generation's card created at the given time.
 */
const singleCard = (overrides: { readonly created?: DateTime.Utc; readonly prompt?: string; readonly status?: typeof GenerationStatusSchema.Type } = {}): typeof GenerationCardSchema.Type => {
  return { created: DateTime.makeUnsafe('2026-03-04T10:00:00.000Z'), draft_id: 'draft', prompt: 'A person in the scene', request_id: 'job', resolution: '2k', status: 'Ready', ...overrides };
};

/**
 * A four-image group's card.
 */
const groupCard = (): typeof GroupCardSchema.Type => {
  return {
    count: 4,
    counts: { active: 0, deleted: 0, failed: 0, queued: 0, ready: 4, unknown: 0 },
    cover_request_id: 'job-1',
    created: DateTime.makeUnsafe('2026-03-04T10:00:00.000Z'),
    draft_id: 'draft',
    kind: 'bulk',
    prompt: 'A person in the scene',
    request_id: 'group',
    resolution: '2k',
    status: 'Ready',
    view_url: '/groups/group',
  };
};

/**
 * When a card was created, in epoch milliseconds.
 */
const createdMillis = (card: typeof GenerationCardSchema.Type) => {
  return DateTime.toEpochMillis(card.created);
};

describe('Gallery order', () => {
  it.prop('orders any cards newest first without dropping or adding one', { times: Schema.Array(CreatedMillis) }, ({ times }) => {
    const cards = Array.map(times, (time) => {
      return singleCard({ created: DateTime.makeUnsafe(time) });
    });

    return Equal.equals(Array.map(newestFirst(cards), createdMillis), Array.sort(times, Order.flip(Order.Number)));
  });
});

describe('Card prompt previews', () => {
  it.prop('shows the start of any saved prompt, cut at the preview length', { prompt: Prompt }, ({ prompt }) => {
    const preview = promptPreview(singleCard({ prompt }));

    if (String.isEmpty(prompt)) {
      return preview === 'No caption saved';
    }

    return String.startsWith(preview)(prompt) && preview.length === Math.min(prompt.length, PROMPT_PREVIEW_LENGTH);
  });
});

describe('Card labels', () => {
  it.each([
    ['ready', 'Ready'],
    ['pending', 'Pending'],
    ['pending', 'Reasoning'],
    ['pending', 'Generating'],
    ['pending', 'Submitting'],
    ['error', 'Failed'],
    ['error', 'Content Moderated'],
    ['error', 'Unknown'],
  ] as const)('shows a %s pill for a %s generation', (state, status) => {
    expect(cardState(singleCard({ status }))).toBe(state);
  });

  it('names a single generation as a composition', () => {
    const card = singleCard();

    expect([cardTitle(card), viewLabel(card), deleteLabel(card)]).toStrictEqual(['Person composition', 'View composition', 'Delete generation from 4 Mar 2026']);
  });

  it('shows no image count or progress on a single generation', () => {
    const card = singleCard();

    expect([groupImageCount(card), groupProgress(card)]).toStrictEqual([Option.none(), Option.none()]);
  });

  it('counts the images of a group card and how many are ready', () => {
    const card = { ...groupCard(), counts: { active: 1, deleted: 0, failed: 0, queued: 0, ready: 3, unknown: 0 } };

    expect([groupImageCount(card), groupProgress(card)]).toStrictEqual([Option.some('4 images'), Option.some('3 of 4 ready')]);
  });

  it('names a group card as a group', () => {
    const card = groupCard();

    expect([cardTitle(card), viewLabel(card), deleteLabel(card)]).toStrictEqual(['Generation group', 'View group', 'Delete group from 4 Mar 2026']);
  });
});

describe('Gallery notice', () => {
  it.each([
    [1, Option.none(), '1 generation shown'],
    [1, Option.some('next'), '1 generation shown · more available'],
    [0, Option.none(), '0 generations shown'],
    [3, Option.some('next'), '3 generations shown · more available'],
  ])('summarises %d shown generations', (count, nextCursor, notice) => {
    expect(collectionNotice(count, nextCursor)).toBe(notice);
  });
});

describe('Deletion targets', () => {
  it('names the group size and explains what deleting a group leaves alone', () => {
    const target = groupDeletion({ count: 4, draft_id: 'draft', request_id: 'group' });

    expect([deletionTitle(target), deletionChoices(target), deletionDescription(target)]).toStrictEqual([
      'Delete this 4-image group?',
      { confirm: 'Delete group', keep: 'Keep group' },
      expect.stringContaining('Running BFL jobs are not cancelled or refunded.'),
    ]);
  });

  it('explains what deleting a single generation leaves alone', () => {
    const target = generationDeletion({ draft_id: 'draft', request_id: 'job' });

    expect([deletionTitle(target), deletionChoices(target), deletionDescription(target)]).toStrictEqual([
      'Delete this generation?',
      { confirm: 'Delete generation', keep: 'Keep generation' },
      expect.stringContaining('does not cancel a BFL job or refund its charge'),
    ]);
  });

  it.each([
    { leaves: false, page: 'gallery', target: groupDeletion({ count: 2, draft_id: 'draft', request_id: 'group' }) },
    { leaves: true, page: 'group', target: groupDeletion({ count: 2, draft_id: 'draft', request_id: 'group' }) },
    { leaves: false, page: 'group', target: generationDeletion({ draft_id: 'draft', request_id: 'job' }) },
  ] as const)('leaves the $page page after deleting a $target._tag: $leaves', ({ leaves, page, target }) => {
    expect(leavesPage(target, page)).toBe(leaves);
  });
});
