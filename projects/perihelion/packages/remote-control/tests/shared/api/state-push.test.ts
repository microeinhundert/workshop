import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Record } from 'effect';

import { WirePushExtent, WireStatePush } from '#src/shared/api/state-push.ts';
import { STATE_PUSH_TYPE } from '#src/shared/model/stage-object.ts';
import { callsOf, literalsOf, requireBody } from '#tests/helpers/cpp-text.ts';
import { STATE_PUSH_FILE, statePushSource } from '#tests/helpers/stage-sources.ts';

layer(NodeServices.layer)('The push of the state against the stage’s own', (it) => {
  it.effect('has the type and the fields the stage writes, in their order', () => {
    return Effect.gen(function* () {
      const text = yield* statePushSource;
      const body = yield* Effect.fromResult(requireBody(STATE_PUSH_FILE, text, 'TArray<uint8> PushOf('));

      assert.deepStrictEqual(literalsOf(body), ['Type', STATE_PUSH_TYPE, ...Record.keys(WireStatePush.from.fields)]);
    });
  });

  it.effect('has a word for each extent the stage pushes', () => {
    return Effect.gen(function* () {
      const text = yield* statePushSource;

      const words = Array.flatMap(callsOf(text, 'PushOf'), (parts) => {
        return literalsOf(Array.join(parts, ','));
      });

      assert.deepStrictEqual(words, [...WirePushExtent.literals]);
    });
  });
});
