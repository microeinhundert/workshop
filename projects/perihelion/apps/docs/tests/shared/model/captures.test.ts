import { assert, describe, it } from '@effect/vitest';
import { ShowSeconds, StageView } from '@microeinhundert/perihelion-remote-control';
import { Array, Effect, Schema } from 'effect';

import { CAPTURES } from '#src/shared/model/captures.ts';

/**
 * Reads the moment each picture says it was taken at, where it names one, as `unreal:capture` takes a View and a
 * second.
 */
const decodePictures = Schema.decodeUnknownEffect(
  Schema.Record(
    Schema.String,
    Schema.Struct({
      taken: Schema.optionalKey(
        Schema.Struct({
          seconds: ShowSeconds,
          view: StageView,
        }),
      ),
    }),
  ),
);

describe('The pictures of the stage', () => {
  it.effect('name a View and a second a capture can take, and each picture of a View that View', () => {
    return Effect.gen(function* () {
      const pictures = yield* decodePictures(CAPTURES);

      const untimed = Array.filter(StageView.literals, (view) => {
        return pictures[`view-${view}`]?.taken?.view !== view;
      });

      assert.deepStrictEqual(untimed, []);
    });
  });
});
