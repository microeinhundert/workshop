import { assert, describe, it } from '@effect/vitest';
import { Effect, Option, Schema } from 'effect';

import { GenerationRecordSchema } from '#src/features/generations/model/generation-record.ts';
import { groupCard, ListedGenerationSchema, ListedGroupSchema } from '#src/features/generations/model/listed-generations.ts';
import { emptyGroup, generation } from '#tests/helpers/generation-records.ts';

/**
 * Encodes a record as the JSON text its row stores.
 */
const encodeBody = Schema.encodeEffect(Schema.fromJsonString(GenerationRecordSchema));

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
        kind: 'single',
        requestId: generation('Ready').requestId,
        resolution: generation('Ready').resolution,
        status: 'Ready',
      });
    });
  });

  it.effect('shows a group whose members were never projected as a group of none', () => {
    return Effect.gen(function* () {
      const body = yield* encodeBody(emptyGroup());

      const listed = yield* decodeListedGroup(body);
      const card = groupCard(listed);

      assert.strictEqual(card.count, 0);
      assert.strictEqual(card.status, 'Empty');
      assert.isTrue(Option.isNone(card.coverRequestId));
    });
  });

  it.effect('shows a group by the last projection of its members', () => {
    return Effect.gen(function* () {
      const body = yield* encodeBody(emptyGroup().observe([generation('Ready'), generation('Generating')]));

      const listed = yield* decodeListedGroup(body);
      const card = groupCard(listed);

      assert.strictEqual(card.count, 2);
      assert.strictEqual(card.status, 'Generating');
      assert.deepStrictEqual(card.coverRequestId, Option.some(generation('Ready').requestId));
    });
  });
});
