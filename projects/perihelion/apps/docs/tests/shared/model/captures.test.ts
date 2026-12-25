import { assert, describe, it } from '@effect/vitest';
import { ShowSeconds, StageView } from '@microeinhundert/perihelion-remote-control';
import { Array, Effect, Schema } from 'effect';

import { CAPTURES } from '#src/shared/model/captures.ts';

/**
 * The Views whose pictures name no second, since nobody wrote it down as they were taken. No other joins them, and a
 * picture taken again names its second and leaves the list.
 */
const WITHOUT_A_SECOND: readonly StageView[] = ['booth', 'stage'];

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
  it.effect('name a View and a second a capture can take, and each picture of a View that View, but for the two whose second is lost', () => {
    return Effect.gen(function* () {
      const pictures = yield* decodePictures(CAPTURES);

      const untimed = Array.filter(StageView.literals, (view) => {
        return pictures[`view-${view}`]?.taken?.view !== view;
      });

      assert.deepStrictEqual(untimed, WITHOUT_A_SECOND);
    });
  });
});
