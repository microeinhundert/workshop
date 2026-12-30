import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { STAGE_API_VERSION } from '@microeinhundert/perihelion-remote-control';
import { Effect, Schema } from 'effect';

import { againstOtherVersion } from '#tests/helpers/remote-stage.ts';

/**
 * The version of the stage's API after the client's.
 */
const NEWER = STAGE_API_VERSION + 1;

/**
 * Writes a value as one line of JSON.
 */
const encodeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Json));

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Get API command', (it) => {
  it.effect('prints the API the stage answered to GetApi, its version, another than the client’s too, and its WebSocket messages, as one line of JSON in the client’s words', () => {
    return Effect.gen(function* () {
      const { printed, sent } = yield* againstOtherVersion(NEWER, ['get-api']);

      const api = yield* encodeJson({
        version: NEWER,
        webSocketMessages: ['stage.subscribe', 'stage.unsubscribe'],
      });

      assert.strictEqual(sent, 1);
      assert.deepStrictEqual(printed, [api]);
    });
  });
});
