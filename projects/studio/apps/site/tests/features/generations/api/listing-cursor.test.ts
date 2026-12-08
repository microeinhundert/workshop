import { assert, describe, it } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';
import { DateTime, Effect, Option } from 'effect';

import { listingCursor, ListingDirectionSchema, requireListingPosition } from '#src/features/generations/api/listing-cursor.ts';
import { ListingCursorSchema } from '#src/shared/model/listing-cursor.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';
import { generationRef } from '#tests/helpers/addresses.ts';

/**
 * A position a listing continues after.
 */
const POSITION = {
  ...generationRef('draft', 'request'),
  time: DateTime.makeUnsafe('2026-01-02T03:04:05.000Z'),
};

describe('Listing cursor', () => {
  it.effect('reads back the position a cursor was issued for', () => {
    return Effect.gen(function* () {
      const cursor = yield* listingCursor(POSITION);

      const position = requireListingPosition(ListingCursorSchema.make(cursor));

      assertSuccess(position, Option.some(POSITION));
    });
  });

  it.effect('reads back that a cursor continues towards newer entries', () => {
    return Effect.gen(function* () {
      const newer = {
        ...POSITION,
        direction: ListingDirectionSchema.make('newer'),
      };

      const cursor = yield* listingCursor(newer);

      assertSuccess(requireListingPosition(ListingCursorSchema.make(cursor)), Option.some(newer));
    });
  });

  it.effect('issues a URL-safe cursor that names none of the position in plain text', () => {
    return Effect.gen(function* () {
      const cursor = yield* listingCursor(POSITION);

      assert.match(cursor, /^[\w-]+$/u);
      assert.notInclude(cursor, 'request');
    });
  });

  it('starts the listing without a cursor', () => {
    const position = requireListingPosition(undefined);

    assertSuccess(position, Option.none());
  });

  it.each([
    {
      cursor: 'not a cursor',
    },
    {
      cursor: 'eyJub3QiOiJhIHBvc2l0aW9uIn0',
    },
  ])('rejects the cursor $cursor, which Studio did not issue', ({ cursor }) => {
    const position = requireListingPosition(ListingCursorSchema.make(cursor));

    assertFailure(
      position,
      ValidationError.make({
        message: 'Invalid listing cursor',
      }),
    );
  });
});
