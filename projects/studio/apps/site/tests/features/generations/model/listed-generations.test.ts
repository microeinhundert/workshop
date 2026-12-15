import { assert, describe, it } from '@effect/vitest';
import { Effect, Option, Schema } from 'effect';

import { RecordBodySchema } from '#src/features/generations/api/generation-rows.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import { generationCard, groupCard, ListedGenerationSchema, ListedGroupSchema } from '#src/features/generations/model/listed-generations.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { A_MINUTE_LATER, CREATED, emptyGroup, generation, listedMember } from '#tests/helpers/generation-records.ts';

/**
 * Encodes a record as the JSON text its row stores.
 */
const encodeBody = Schema.encodeEffect(RecordBodySchema);

/**
 * Reads a stored generation's body as a listing does.
 */
const decodeListedGeneration = Schema.decodeEffect(Schema.fromJsonString(ListedGenerationSchema));

/**
 * Reads a stored group's body as a listing does.
 */
const decodeListedGroup = Schema.decodeEffect(Schema.fromJsonString(ListedGroupSchema));

describe('Listed generations', () => {
  it.effect('reads a stored generation as a single card with the fields cards show', () => {
    return Effect.gen(function* () {
      const body = yield* encodeBody(generation('Ready'));

      const listed = yield* decodeListedGeneration(body);

      assert.deepStrictEqual(listed, {
        created: generation('Ready').created,
        draftId: generation('Ready').draftId,
        error: Option.none(),
        kind: 'single',
        requestId: generation('Ready').requestId,
        resolution: generation('Ready').resolution,
        status: 'Ready',
      });
    });
  });

  it.effect('keeps the reason a stored generation failed for on its card', () => {
    return Effect.gen(function* () {
      const failed = Generation.make({
        created: CREATED,
        draftId: DraftIdSchema.make('draft'),
        error: Option.some('BFL refused the request (HTTP 402).'),
        requestId: RequestIdSchema.make('request'),
        resolution: '2k',
        status: 'Rejected',
      });

      const body = yield* encodeBody(failed);
      const listed = yield* decodeListedGeneration(body);

      assert.deepStrictEqual(listed.error, Option.some('BFL refused the request (HTTP 402).'));
    });
  });

  it.effect('shows a group whose members were never projected as a group of none', () => {
    return Effect.gen(function* () {
      const body = yield* encodeBody(emptyGroup());

      const listed = yield* decodeListedGroup(body);
      const card = groupCard(listed, CREATED);

      assert.strictEqual(card.count, 0);
      assert.strictEqual(card.status, 'Empty');
      assert.isTrue(Option.isNone(card.coverRequestId));
    });
  });

  it.effect('shows a group by the last projection of its members', () => {
    return Effect.gen(function* () {
      const body = yield* encodeBody(emptyGroup().observe([listedMember('Ready'), listedMember('Generating')]));

      const listed = yield* decodeListedGroup(body);
      const card = groupCard(listed, CREATED);

      assert.strictEqual(card.count, 2);
      assert.strictEqual(card.status, 'Generating');
      assert.deepStrictEqual(card.coverRequestId, Option.some(generation('Ready').requestId));
    });
  });

  it.effect('counts a member that was submitting a minute ago as of unknown outcome on its group card', () => {
    return Effect.gen(function* () {
      const body = yield* encodeBody(emptyGroup().observe([listedMember('Ready'), listedMember('Submitting')]));

      const listed = yield* decodeListedGroup(body);
      const card = groupCard(listed, A_MINUTE_LATER);

      assert.deepInclude(card.counts, {
        active: 0,
        unknown: 1,
      });
      assert.strictEqual(card.status, 'Needs attention');
    });
  });

  it.effect('shows a generation that was submitting a minute ago as of unknown outcome', () => {
    return Effect.gen(function* () {
      const body = yield* encodeBody(generation('Submitting'));

      const listed = yield* decodeListedGeneration(body);
      const card = generationCard(listed, A_MINUTE_LATER);

      assert.strictEqual(card.status, 'Unknown');
    });
  });
});
