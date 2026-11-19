import { describe, it } from '@effect/vitest';
import { Array, DateTime, Equal, Option, Order, Schema, String } from 'effect';
import { expect } from 'vite-plus/test';

import { cardState, cardTitle, collectionNotice, deleteLabel, groupImageCount, groupProgress, newestFirst, promptPreview, viewLabel } from '@/features/generations/model/gallery-display';
import type { GenerationCardSchema, GroupCardSchema } from '@/features/generations/model/gallery-views';
import type { GenerationStatusSchema } from '@/features/generations/model/generation-status';
import { IdentifierSchema } from '@/shared/model/identity';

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
const singleCard = ({
  prompt = 'A person in the scene',
  ...overrides
}: { readonly created?: DateTime.Utc; readonly prompt?: string; readonly status?: typeof GenerationStatusSchema.Type } = {}): typeof GenerationCardSchema.Type => {
  return {
    created: DateTime.makeUnsafe('2026-03-04T10:00:00.000Z'),
    draftId: IdentifierSchema.make('draft'),
    input: { prompt },
    requestId: IdentifierSchema.make('job'),
    resolution: '2k',
    status: 'Ready',
    ...overrides,
  };
};

/**
 * A four-image group's card.
 */
const groupCard = (): typeof GroupCardSchema.Type => {
  return {
    count: 4,
    counts: { active: 0, deleted: 0, failed: 0, queued: 0, ready: 4, unknown: 0 },
    cover_request_id: IdentifierSchema.make('job-1'),
    created: DateTime.makeUnsafe('2026-03-04T10:00:00.000Z'),
    draftId: IdentifierSchema.make('draft'),
    input: { prompt: 'A person in the scene' },
    kind: 'bulk',
    requestId: IdentifierSchema.make('group'),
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
