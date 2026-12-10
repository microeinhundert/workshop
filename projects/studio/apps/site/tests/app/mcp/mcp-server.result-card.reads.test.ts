import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import type { WireRef } from '#tests/helpers/addresses.ts';
import { countingStatements } from '#tests/helpers/counted-statements.ts';
import { forgetPreviews } from '#tests/helpers/forgotten-previews.ts';
import { IMAGE_WORK_TIMEOUT } from '#tests/helpers/image-work-timeout.ts';
import { migratedDatabase, openingDatabase } from '#tests/helpers/memory-database.ts';
import { resultCardOf } from '#tests/helpers/result-card-meta.ts';
import { type Studio, studio } from '#tests/helpers/studio-fixture.ts';

/**
 * The statements that read a generation's record.
 */
const GENERATION_READS = /FROM generations/u;

/**
 * The tile preview a single image's card is drawn from.
 */
const CARD_TILE = 'tile-640';

/**
 * Asks for the result of an image and answers how many records of generations that call read, once its card carries a
 * preview.
 */
const cardReads = Effect.fnUntraced(function* (fixture: Studio, counted: { readonly count: (pattern: RegExp) => number }, ref: WireRef) {
  const before = counted.count(GENERATION_READS);
  const result = yield* fixture.call('compose_result', ref);
  const card = yield* resultCardOf(result);
  assert.isDefined(card.images[0]?.preview);

  return counted.count(GENERATION_READS) - before;
});

describe(
  'Reads of the result card',
  {
    timeout: IMAGE_WORK_TIMEOUT,
  },
  () => {
    it.effect('reads the record of an image once for its card, whether or not its preview is cached', () => {
      return Effect.gen(function* () {
        const database = yield* migratedDatabase;
        const counted = countingStatements(database);

        const fixture = yield* studio({
          replacements: openingDatabase(counted.database),
        });

        const { ref } = yield* fixture.completed;

        const warm = yield* cardReads(fixture, counted, ref);
        yield* forgetPreviews(fixture, CARD_TILE);
        const cold = yield* cardReads(fixture, counted, ref);

        // The tool's own read and the card's; a cold card adds only the check that follows storing its rendered
        // preview.
        assert.deepStrictEqual([warm, cold], [2, 3]);
      });
    });
  },
);
