import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Order, Record, Schema } from 'effect';
import { findAll } from 'effect/sql/SqlSchema';

import { listedBody } from '#src/features/generations/api/generation-rows.ts';
import { SqlGenerations } from '#src/features/generations/api/sql-generations.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
import { promptedGeneration } from '#tests/helpers/generation-records.ts';
import { migratedDatabase } from '#tests/helpers/memory-database.ts';
import { userRecords } from '#tests/helpers/user-records.ts';

/**
 * A JSON object as the plain record its keys name.
 */
const PlainRecordSchema = Schema.Record(Schema.String, Schema.Unknown);

/**
 * A selected body decoded as the plain record its JSON holds.
 */
const PlainBodySchema = Schema.Struct({
  body: Schema.fromJsonString(PlainRecordSchema),
});

/**
 * The sorted keys of a record.
 */
const sortedKeys = (record: { readonly [key: string]: unknown }) => {
  return Array.sort(Record.keys(record), Order.String);
};

/**
 * The body a listing selects of the one generation stored for the owner, as a plain record.
 */
const selectedBody = Effect.gen(function* () {
  const database = yield* migratedDatabase;
  const generations = new SqlGenerations(userRecords(database, OWNER));
  yield* generations.claim(promptedGeneration('request-1', 'A prompt'));

  const rows = yield* findAll({
    execute: () => {
      return database.sql`SELECT ${listedBody(database.sql)} AS body FROM generations`;
    },
    Request: Schema.Void,
    Result: PlainBodySchema,
  })();

  const row = yield* Effect.fromOption(Array.head(rows));

  return row.body;
});

describe('The body a listing selects', () => {
  it.effect('holds the fields a card shows of the record and none of the rest', () => {
    return Effect.gen(function* () {
      const body = yield* selectedBody;

      assert.deepStrictEqual(sortedKeys(body), ['created', 'draftId', 'input', 'requestId', 'resolution', 'status']);
    });
  });

  it.effect('holds the input fields a history entry shows and none of the rest', () => {
    return Effect.gen(function* () {
      const body = yield* selectedBody;
      const input = yield* Schema.decodeUnknownEffect(PlainRecordSchema)(body.input);

      assert.deepStrictEqual(sortedKeys(input), ['boxes', 'prompt']);
    });
  });
});
