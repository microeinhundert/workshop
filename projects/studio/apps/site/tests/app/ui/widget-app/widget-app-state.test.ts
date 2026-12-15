import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { cardOf, cardThumbnailShare, trackedGenerationOf } from '#src/app/ui/widget-app/widget-app-state.ts';
import { ATTACHED_DRAFT_CARD, EMPTY_DRAFT_CARD, toolResultOf } from '#tests/helpers/draft-cards.ts';

/**
 * The origin the widget opens links on.
 */
const ORIGIN = 'https://studio.example.org';

/**
 * A generating image of a result card, with a download on the widget's origin and details on another.
 */
const GENERATING_IMAGE = {
  detailsUrl: 'https://elsewhere.example.org/result',
  downloadUrl: `${ORIGIN}/download`,
  draftId: 'draft-1',
  requestId: 'request-1',
  status: 'Pending',
};

/**
 * The tool result of a result card of the given images.
 */
const resultCardResult = (...images: readonly (typeof GENERATING_IMAGE)[]) => {
  return {
    _meta: {
      'studio/resultCard': {
        images,
      },
    },
  };
};

/**
 * The kind of card a tool result is shown as, none for a result no card shows.
 */
const kindOf = (result: Parameters<typeof cardOf>[1]) => {
  return Option.map(cardOf(ORIGIN, result), ({ _tag }) => {
    return _tag;
  });
};

describe('Widget app state', () => {
  it.effect('shows a tool result that carries a draft card as that draft card, with its thumbnails to share', () => {
    return Effect.gen(function* () {
      const result = yield* toolResultOf(ATTACHED_DRAFT_CARD);
      const card = cardOf(ORIGIN, result);

      assert.deepStrictEqual(
        [
          Option.map(card, ({ _tag }) => {
            return _tag;
          }),
          Option.flatMap(card, cardThumbnailShare),
        ],
        [
          Option.some('DraftCard'),
          Option.some({
            draftId: ATTACHED_DRAFT_CARD.id,
            thumbnails: ATTACHED_DRAFT_CARD.thumbnails,
          }),
        ],
      );
    });
  });

  it.effect('shares no thumbnails of a draft card without any', () => {
    return Effect.gen(function* () {
      const result = yield* toolResultOf(EMPTY_DRAFT_CARD);
      const card = cardOf(ORIGIN, result);

      assert.deepStrictEqual(Option.flatMap(card, cardThumbnailShare), Option.none());
    });
  });

  it('shows a tool result that carries a result card as that card, keeping only the links on its origin, and tracks its one generating image', () => {
    const card = cardOf(ORIGIN, resultCardResult(GENERATING_IMAGE));

    assert.deepStrictEqual(
      [
        Option.map(card, (shown) => {
          return shown.card;
        }),
        Option.flatMap(card, trackedGenerationOf),
      ],
      [
        Option.some({
          images: [
            {
              downloadUrl: GENERATING_IMAGE.downloadUrl,
              draftId: GENERATING_IMAGE.draftId,
              requestId: GENERATING_IMAGE.requestId,
              status: GENERATING_IMAGE.status,
            },
          ],
        }),
        Option.some({
          draftId: GENERATING_IMAGE.draftId,
          requestId: GENERATING_IMAGE.requestId,
        }),
      ],
    );
  });

  it.effect('shows the draft card of a tool result that carries a result card too, which no Studio tool sends, and tracks nothing', () => {
    return Effect.gen(function* () {
      const draft = yield* toolResultOf(ATTACHED_DRAFT_CARD);

      const both = {
        _meta: {
          ...draft._meta,
          ...resultCardResult(GENERATING_IMAGE)._meta,
        },
      };

      const card = cardOf(ORIGIN, both);

      assert.deepStrictEqual([kindOf(both), Option.flatMap(card, trackedGenerationOf)], [Option.some('DraftCard'), Option.none()]);
    });
  });

  it('tracks no generation of a result card of a group', () => {
    const card = cardOf(ORIGIN, resultCardResult(GENERATING_IMAGE, GENERATING_IMAGE));

    assert.deepStrictEqual(Option.flatMap(card, trackedGenerationOf), Option.none());
  });

  it('shows a tool result that carries a snapshot card as that card', () => {
    assert.deepStrictEqual(
      kindOf({
        _meta: {
          'studio/snapshotCard': {
            snapshots: [],
          },
        },
      }),
      Option.some('SnapshotCard'),
    );
  });

  it('shows no card for a tool result whose data is of no kind of card', () => {
    assert.deepStrictEqual(
      kindOf({
        _meta: {
          'studio/unknownCard': {},
        },
      }),
      Option.none(),
    );
  });
});
