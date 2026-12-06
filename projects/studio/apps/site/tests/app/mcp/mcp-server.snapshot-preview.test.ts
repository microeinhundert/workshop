import { assert, describe, it } from '@effect/vitest';
import { createRequests } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { firstOf } from '@microeinhundert/test-kit/shared/lib/first-of.ts';
import { Array, Effect, Number, Option, pipe, Predicate, Result } from 'effect';
import { McpSchema } from 'effect/ai';
import { Base64 } from 'effect/encoding';

import { MAX_CARD_PREVIEW_TOTAL_BYTES } from '#src/features/results/model/result-card-budget.ts';
import type { SnapshotCardSchema } from '#src/features/snapshots/model/snapshot-card.ts';
import { metadataOf } from '#tests/helpers/image-inspection.ts';
import { IMAGE_WORK_TIMEOUT } from '#tests/helpers/image-work-timeout.ts';
import { snapshotCardOf } from '#tests/helpers/snapshot-card-meta.ts';
import { detailUnder, lastPage, snapshotToolStudio } from '#tests/helpers/snapshot-tools.ts';
import { blocksOf, summaryText } from '#tests/helpers/tool-content.ts';

/**
 * A fixture whose provider holds the photographs commons:1 to commons:12 under CC BY, and commons:13 under CC BY-ND.
 */
const holdingPhotographs = snapshotToolStudio({
  details: [
    ...Array.map(Array.range(1, 12), (pageId) => {
      return detailUnder(pageId, 'cc-by');
    }),
    detailUnder(13, 'cc-by-nd'),
  ],
  search: () => {
    return lastPage([]);
  },
});

/**
 * The snapshot IDs commons:1 to commons:`count`.
 */
const commonsIds = (count: number) => {
  return Array.map(Array.range(1, count), (pageId) => {
    return `commons:${pageId}`;
  });
};

/**
 * The bytes of every picture a card carries, in the order of its tiles.
 */
const picturesOf = (card: typeof SnapshotCardSchema.Type) => {
  return Array.flatMap(card.snapshots, ({ picture }) => {
    return pipe(
      Option.fromUndefinedOr(picture),
      Option.flatMap(({ data }) => {
        return Result.getSuccess(Base64.decode(data));
      }),
      Option.toArray,
    );
  });
};

/**
 * The widths of every picture a card carries.
 */
const pictureWidthsOf = (card: typeof SnapshotCardSchema.Type) => {
  return Effect.forEach(
    picturesOf(card),
    (picture) => {
      return Effect.map(metadataOf(picture), (metadata) => {
        return metadata.width;
      });
    },
    {
      concurrency: 1,
    },
  );
};

describe(
  'Snapshot card of snapshot_preview',
  {
    timeout: IMAGE_WORK_TIMEOUT,
  },
  () => {
    it.live('shows one snapshot with its title, its ID and a picture 640 pixels wide, fetched from the provider’s allowed host', () => {
      return Effect.gen(function* () {
        const fixture = yield* holdingPhotographs;

        const response = yield* fixture.call('snapshot_preview', {
          ids: ['commons:1'],
        });

        const card = yield* snapshotCardOf(response);

        const tile = yield* firstOf(card.snapshots);

        assert.strictEqual(tile.id, 'commons:1');
        assert.strictEqual(tile.title, 'Photo 1');
        const widths = yield* pictureWidthsOf(card);

        assert.deepStrictEqual(widths, [640]);
        assert.lengthOf(createRequests(fixture.fetch)('upload.wikimedia.org/wikipedia/commons/thumb/'), 1);
      });
    });

    it.live('shows several snapshots as tiles 320 pixels wide, in the order asked, each once', () => {
      return Effect.gen(function* () {
        const fixture = yield* holdingPhotographs;

        const response = yield* fixture.call('snapshot_preview', {
          ids: ['commons:3', 'commons:1', 'commons:3'],
        });

        const card = yield* snapshotCardOf(response);

        assert.deepStrictEqual(
          Array.map(card.snapshots, (tile) => {
            return tile.id;
          }),
          ['commons:3', 'commons:1'],
        );
        const widths = yield* pictureWidthsOf(card);

        assert.deepStrictEqual(widths, [320, 320]);
      });
    });

    it.live('keeps the pictures of 12 snapshots within the card’s budget', () => {
      return Effect.gen(function* () {
        const fixture = yield* holdingPhotographs;

        const response = yield* fixture.call('snapshot_preview', {
          ids: commonsIds(12),
        });

        const card = yield* snapshotCardOf(response);

        const pictures = picturesOf(card);

        assert.lengthOf(pictures, 12);
        assert.isAtMost(
          Number.sumAll(
            Array.map(pictures, (picture) => {
              return picture.length;
            }),
          ),
          MAX_CARD_PREVIEW_TOTAL_BYTES,
        );
      });
    });

    it.live('tells the model which snapshots the person sees, with no pixels in its result', () => {
      return Effect.gen(function* () {
        const fixture = yield* holdingPhotographs;

        const response = yield* fixture.call('snapshot_preview', {
          ids: ['commons:1', 'commons:13'],
        });

        const shown = yield* fixture.tool('snapshot_preview', {
          ids: ['commons:1', 'commons:13'],
        });

        const summary = yield* summaryText(response);

        assert.deepStrictEqual(
          Array.map(shown.snapshots, (tile) => {
            return [tile.id, tile.shown];
          }),
          [
            ['commons:1', true],
            ['commons:13', false],
          ],
        );
        assert.lengthOf(blocksOf(response, McpSchema.ImageContent), 0);
        assert.notInclude(summary, '"data"');
      });
    });

    it.live('keeps a tile with a note for a snapshot the licence mode refuses or the provider does not hold, without fetching it, and still shows the others', () => {
      return Effect.gen(function* () {
        const fixture = yield* holdingPhotographs;

        const response = yield* fixture.call('snapshot_preview', {
          ids: ['commons:13', 'commons:99', 'commons:2'],
        });

        const card = yield* snapshotCardOf(response);

        assert.deepStrictEqual(
          Array.map(card.snapshots, (tile) => {
            return [tile.id, tile.title, Predicate.isNotUndefined(tile.picture), Predicate.isNotUndefined(tile.note)];
          }),
          [
            ['commons:13', 'Photo 13', false, true],
            ['commons:99', undefined, false, true],
            ['commons:2', 'Photo 2', true, false],
          ],
        );
        assert.lengthOf(createRequests(fixture.fetch)('upload.wikimedia.org'), 1);
      });
    });

    it.live('refuses more than 12 snapshot IDs before fetching anything', () => {
      return Effect.gen(function* () {
        const fixture = yield* holdingPhotographs;

        const failure = yield* fixture.toolError('snapshot_preview', {
          ids: commonsIds(13),
        });

        assert.include(failure.message, 'Show at most 12 snapshots at a time');
        assert.lengthOf(createRequests(fixture.fetch)('upload.wikimedia.org'), 0);
      });
    });
  },
);
