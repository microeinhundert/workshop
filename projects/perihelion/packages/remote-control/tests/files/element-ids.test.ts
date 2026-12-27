import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Option, Schema } from 'effect';

import { WireStoredDrawing } from '#src/shared/api/screen-drawings-wire.ts';
import { elementIdsSource } from '#tests/helpers/stage-sources.ts';

/**
 * The stage's list: ids of elements, each with whether the stage names it in its state.
 */
const ElementIds = Schema.fromJsonString(
  Schema.NonEmptyArray(
    Schema.Struct({
      Id: Schema.String,
      IsNamed: Schema.Boolean,
    }),
  ),
);

/**
 * Reads a drawing as the state reports it.
 */
const decodeDrawing = Schema.decodeOption(WireStoredDrawing);

/**
 * Whether the client reads a drawing of one element with an `id` from the state.
 */
const isRead = (id: string) => {
  return Option.isSome(
    decodeDrawing({
      Elements: [id],
      Name: 'Logo',
    }),
  );
};

layer(NodeServices.layer)('The ids of a drawing’s elements against the stage’s', (it) => {
  it.effect('reads every id the stage names in its state, and takes none the stage leaves out', () => {
    return Effect.gen(function* () {
      const text = yield* elementIdsSource;
      const rows = yield* Schema.decodeEffect(ElementIds)(text);

      const told = Array.map(rows, ({ Id }) => {
        return {
          Id,
          IsNamed: isRead(Id),
        };
      });

      assert.deepStrictEqual(told, [...rows]);
    });
  });
});
