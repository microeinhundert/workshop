import { assert, describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { Array, DateTime, Equal, Number, Option, Order, Schema, String } from 'effect';

import { cardState, cardTitle, collectionNotice, deleteLabel, groupImageCount, groupProgress, newestFirst, promptPreview, viewLabel } from '#src/features/generations/model/gallery-display.ts';
import type { GenerationCardSchema, GroupCardSchema } from '#src/features/generations/model/gallery-views.ts';
import type { GenerationStatusSchema } from '#src/features/generations/model/generation-status.ts';
import { IdentifierSchema } from '#src/shared/model/identifiers.ts';

/**
 * Longest prompt excerpt a card shows.
 */
const PROMPT_PREVIEW_LENGTH = 180;

/**
 * Creation times of cards, in epoch milliseconds between 2001 and 2033.
 */
const CreatedMillis = Schema.Int.check(
  Schema.isBetween({
    maximum: 2_000_000_000_000,
    minimum: 1_000_000_000_000,
  }),
);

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
}: {
  readonly created?: DateTime.Utc;
  readonly prompt?: string;
  readonly status?: typeof GenerationStatusSchema.Type;
} = {}): typeof GenerationCardSchema.Type => {
  return {
    created: DateTime.makeUnsafe('2026-03-04T10:00:00.000Z'),
    draftId: IdentifierSchema.make('draft'),
    input: {
      prompt,
    },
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
    counts: {
      active: 0,
      deleted: 0,
      failed: 0,
      queued: 0,
      ready: 4,
      unknown: 0,
    },
    coverRequestId: Option.some('job-1'),
    created: DateTime.makeUnsafe('2026-03-04T10:00:00.000Z'),
    draftId: IdentifierSchema.make('draft'),
    input: {
      prompt: 'A person in the scene',
    },
    kind: 'bulk',
    requestId: IdentifierSchema.make('group'),
    resolution: '2k',
    status: 'Ready',
    viewUrl: '/groups/group',
  };
};

/**
 * When a card was created, in epoch milliseconds.
 */
const createdMillis = (card: typeof GenerationCardSchema.Type) => {
  return DateTime.toEpochMillis(card.created);
};

describe('Gallery display', () => {
  it.prop(
    'orders any cards newest first without dropping or adding one',
    {
      times: Schema.Array(CreatedMillis),
    },
    ({ times }) => {
      const cards = Array.map(times, (time) => {
        return singleCard({
          created: DateTime.makeUnsafe(time),
        });
      });

      return Equal.equals(Array.map(newestFirst(cards), createdMillis), Array.sort(times, Order.flip(Order.Number)));
    },
  );

  it.prop(
    'previews the start of any saved prompt, cut at the preview length',
    {
      prompt: Prompt,
    },
    ({ prompt }) => {
      const preview = promptPreview(
        singleCard({
          prompt,
        }),
      );

      if (String.isEmpty(prompt)) {
        return preview === 'No caption saved';
      }

      return String.startsWith(preview)(prompt) && preview.length === Number.min(prompt.length, PROMPT_PREVIEW_LENGTH);
    },
  );

  it.each([
    {
      state: 'ready',
      status: 'Ready',
    },
    {
      state: 'pending',
      status: 'Pending',
    },
    {
      state: 'pending',
      status: 'Reasoning',
    },
    {
      state: 'pending',
      status: 'Generating',
    },
    {
      state: 'pending',
      status: 'Submitting',
    },
    {
      state: 'error',
      status: 'Failed',
    },
    {
      state: 'error',
      status: 'Content Moderated',
    },
    {
      state: 'error',
      status: 'Unknown',
    },
  ] as const)('shows a $state pill for a $status generation', ({ state, status }) => {
    assert.strictEqual(
      cardState(
        singleCard({
          status,
        }),
      ),
      state,
    );
  });

  it('names a single generation as a composition', () => {
    const card = singleCard();

    assert.strictEqual(cardTitle(card), 'Person composition');
    assert.strictEqual(viewLabel(card), 'View composition');
    assert.strictEqual(deleteLabel(card), 'Delete generation from 4 Mar 2026');
  });

  it('shows no image count or progress on a single generation', () => {
    const card = singleCard();

    assertNone(groupImageCount(card));
    assertNone(groupProgress(card));
  });

  it('counts the images of a group card and how many are ready', () => {
    const card = {
      ...groupCard(),
      counts: {
        active: 1,
        deleted: 0,
        failed: 0,
        queued: 0,
        ready: 3,
        unknown: 0,
      },
    };

    assertSome(groupImageCount(card), '4 images');
    assertSome(groupProgress(card), '3 of 4 ready');
  });

  it('names a group card as a group', () => {
    const card = groupCard();

    assert.strictEqual(cardTitle(card), 'Generation group');
    assert.strictEqual(viewLabel(card), 'View group');
    assert.strictEqual(deleteLabel(card), 'Delete group from 4 Mar 2026');
  });

  it.each([
    {
      count: 1,
      nextCursor: Option.none(),
      notice: '1 generation shown',
    },
    {
      count: 1,
      nextCursor: Option.some('next'),
      notice: '1 generation shown · more available',
    },
    {
      count: 0,
      nextCursor: Option.none(),
      notice: '0 generations shown',
    },
    {
      count: 3,
      nextCursor: Option.some('next'),
      notice: '3 generations shown · more available',
    },
  ])('summarises $count shown generations as "$notice"', ({ count, nextCursor, notice }) => {
    assert.strictEqual(collectionNotice(count, nextCursor), notice);
  });
});
