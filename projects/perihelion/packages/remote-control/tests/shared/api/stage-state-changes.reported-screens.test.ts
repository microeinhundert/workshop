import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Stream, Struct } from 'effect';

import { stateChanges } from '#src/shared/api/stage-state-changes.ts';
import { FILLED_AS_READ, filledState } from '#tests/helpers/reported-state.ts';
import { stageStandIn } from '#tests/helpers/stand-in-stage.ts';
import { webSocketServicesTo } from '#tests/helpers/stand-in-web-socket.ts';

layer(NodeServices.layer, {
  excludeTestServices: true,
})('A push of the state with pictures, written by hand from the stage’s structs', (it) => {
  it.effect('is read as GetState’s answer is, with the flash forecast the stage has come to', () => {
    return Effect.gen(function* () {
      const state = yield* filledState;

      const standIn = yield* stageStandIn({
        State: Struct.assign(state, {
          FlashForecast: 'SomeHeldBack',
        }),
        Type: 'StageStateChanged',
      });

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
});
