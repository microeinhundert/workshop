import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option, Order, Record, Schema } from 'effect';
import { findAll } from 'effect/sql/SqlSchema';

import { LayoutElementIdSchema } from '#src/features/drafts/model/layout-element-id.ts';
import { type LayoutRow, LayoutRowSchema } from '#src/features/drafts/model/layout-rows.ts';
import { listedBody, recordRow } from '#src/features/generations/api/generation-rows.ts';
import { SqlGenerations } from '#src/features/generations/api/sql-generations.ts';
import type { GenerationRecord } from '#src/features/generations/model/generation-record.ts';
import { GenerationGroup } from '#src/features/generations/model/generation-group.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import { DraftIdSchema, GenerationRefSchema, ImageIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
import { draft } from '#tests/helpers/complete-draft.ts';
import { CREATED, emptyGroup, generation, promptedGeneration } from '#tests/helpers/generation-records.ts';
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
const sortedKeys = (record: typeof PlainRecordSchema.Type) => {
  return Array.sort(Record.keys(record), Order.String);
};

/**
 * A layout row that places an element of the scene.
 */
const LAYOUT_ROW: LayoutRow = {
  desc: 'A hat',
  from: null,
  id: LayoutElementIdSchema.make('hat_1'),
  srcBbox: null,
  tgtBbox: [10, 20, 30, 40],
};

/**
 * A ready generation that belongs to group `group`, so it shows only through its group.
 */
const groupMember = () => {
  return Generation.make({
    created: CREATED,
    draftId: DraftIdSchema.make('draft'),
    groupId: RequestIdSchema.make('group'),
    requestId: RequestIdSchema.make('member'),
    resolution: '2k',
    status: 'Ready',
  });
};

/**
 * A ready generation of request `request-1` composed with a layout row and a parent generation.
 */
const layoutGeneration = () => {
  return Generation.make({
    created: CREATED,
    draftId: DraftIdSchema.make('draft'),
    input: {
      answers: {},
      boxes: [LAYOUT_ROW],
      outfits: [],
      parent: Option.some(
        GenerationRefSchema.make({
          draftId: DraftIdSchema.make('draft'),
          requestId: RequestIdSchema.make('parent'),
        }),
      ),
      person: {
        id: ImageIdSchema.make('person'),
      },
      prompt: 'A prompt',
      references: [],
      resolution: '2k',
      scene: {
        id: ImageIdSchema.make('scene'),
      },
    },
    requestId: RequestIdSchema.make('request-1'),
    resolution: '2k',
    status: 'Ready',
  });
};

/**
 * A new group `group` of draft `draft`, composed from the complete draft.
 */
const composedGroup = () => {
  return Effect.fromResult(
    GenerationGroup.requireNewGroup({
      composition: draft(),
      now: CREATED,
      ref: GenerationRefSchema.make({
        draftId: DraftIdSchema.make('draft'),
        requestId: RequestIdSchema.make('group'),
      }),
    }),
  );
};

/**
 * The body a listing selects of the one record stored for the owner, as a plain record.
 */
const selectedBodyOf = Effect.fn('selectedBodyOf')(function* (record: GenerationRecord) {
  const database = yield* migratedDatabase;
  const generations = new SqlGenerations(userRecords(database, OWNER));
  yield* generations.claim(record);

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

/**
 * The body a listing selects of the one generation stored for the owner, as a plain record.
 */
const selectedBody = selectedBodyOf(promptedGeneration('request-1', 'A prompt'));

describe('Generation rows', () => {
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

    it.effect('holds the prompt of the input of a group', () => {
      return Effect.gen(function* () {
        const group = yield* composedGroup();
        const body = yield* selectedBodyOf(group);
        const input = yield* Schema.decodeUnknownEffect(PlainRecordSchema)(body.input);

        assert.include(sortedKeys(input), 'prompt');
      });
    });

    it.effect('holds the layout rows of the input as an array and its parent beside them', () => {
      return Effect.gen(function* () {
        const body = yield* selectedBodyOf(layoutGeneration());
        const input = yield* Schema.decodeUnknownEffect(PlainRecordSchema)(body.input);
        const boxes = yield* Schema.decodeUnknownEffect(Schema.Array(LayoutRowSchema))(input.boxes);

        assert.deepStrictEqual(sortedKeys(input), ['boxes', 'parent', 'prompt']);
        assert.deepStrictEqual(boxes, [LAYOUT_ROW]);
      });
    });
  });

  describe('The columns of a row', () => {
    it.effect('encodes a listed record as is_listed 1, the integer every SQLite driver binds', () => {
      return Effect.gen(function* () {
        const alone = yield* recordRow(OWNER, generation('Ready'));
        const group = yield* recordRow(OWNER, emptyGroup());

        assert.strictEqual(alone.isListed, 1);
        assert.strictEqual(group.isListed, 1);
      });
    });

    it.effect('encodes a group member as is_listed 0', () => {
      return Effect.gen(function* () {
        const member = yield* recordRow(OWNER, groupMember());

        assert.strictEqual(member.isListed, 0);
      });
    });
  });
});
