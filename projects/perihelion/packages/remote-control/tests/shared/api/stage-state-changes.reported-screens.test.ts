import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, type Schema, Stream, Struct } from 'effect';

import { stateChanges } from '#src/shared/api/stage-state-changes.ts';
import { FILLED_AS_READ, filledState } from '#tests/helpers/reported-state.ts';
import { stageStandIn } from '#tests/helpers/stand-in-stage.ts';
import { webSocketServicesTo } from '#tests/helpers/stand-in-web-socket.ts';
import { changesPush, pushedForm, wholePush } from '#tests/helpers/state-pushes.ts';

/**
 * What the stage pushes once a reader has the state of an act, from the first act on: the next act alone, then with the
 * presets removed.
 */
const CHANGES_AFTER: readonly Schema.JsonObject[] = [
  {
    Act: 2,
  },
  {
    Act: 3,
    ScreenPresets: [],
  },
];

layer(NodeServices.layer, {
  excludeTestServices: true,
})('A push of the state with pictures, written by hand from the stage’s structs', (it) => {
  it.effect('is read as GetState’s answer is, with the flash forecast the stage has come to', () => {
    return Effect.gen(function* () {
      const state = yield* filledState;

      const standIn = yield* stageStandIn(
        wholePush(
          pushedForm(
            Struct.assign(state, {
              FlashForecast: 'SomeHeldBack',
            }),
          ),
        ),
      );

      const services = yield* webSocketServicesTo(standIn.port);
      const states = yield* stateChanges.pipe(Stream.take(1), Stream.runCollect, Effect.provideContext(services));

      yield* standIn.unsubscribed;

      const read = Array.map(states, Struct.pick(['flashForecast', 'screenPresets', 'screens']));

      assert.deepStrictEqual(read, [
        {
          ...FILLED_AS_READ,
          flashForecast: 'some-held-back',
        },
      ]);
    });
  });

  it.effect('gives the presets read before while the pushes leave them as they are, and reads them again once they change', () => {
    return Effect.gen(function* () {
      const state = yield* filledState;

      const standIn = yield* stageStandIn(
        wholePush(
          pushedForm(
            Struct.assign(state, {
              Act: 1,
            }),
          ),
        ),
      );

      const services = yield* webSocketServicesTo(standIn.port);

      const states = yield* stateChanges.pipe(
        Stream.tap(({ act }) => {
          return standIn.publish(changesPush(CHANGES_AFTER[act - 1] ?? {}));
        }),
        Stream.take(3),
        Stream.runCollect,
        Effect.provideContext(services),
      );

      yield* standIn.unsubscribed;

      const [first, second, third] = Array.map(states, ({ screenPresets }) => {
        return screenPresets;
      });

      assert.deepStrictEqual(first, FILLED_AS_READ.screenPresets);
      assert.strictEqual(second, first);
      assert.deepStrictEqual(third, []);
    });
  });
});
