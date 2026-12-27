import { assert, describe, it } from '@effect/vitest';
import { assertFailure } from '@effect/vitest/utils';
import { unexpectedAt } from '@microeinhundert/test-kit';
import { Effect, String } from 'effect';

import { RemoteAnswerUnreadable } from '#src/shared/model/remote-control-failures.ts';
import { STAGE_API_VERSION } from '#src/shared/model/stage-api.ts';
import { STORE_DRAWINGS_MESSAGE, SUBSCRIBE_MESSAGE, UNSUBSCRIBE_MESSAGE } from '#src/shared/model/stage-object.ts';
import { answered, bodiesOf } from '#tests/helpers/scripted-remote-control.ts';
import { sessionQuotes, stageCallOf } from '#tests/helpers/session-quotes.ts';
import { againstAnyStage } from '#tests/helpers/stage-remote-fixtures.ts';

describe('Stage remote API', () => {
  it.effect('reads the API’s version and the stage’s own WebSocket messages from the return value of GetApi, as the documented session answered it, a version the client is built for', () => {
    return Effect.gen(function* () {
      const session = yield* sessionQuotes;

      const { requests, result } = yield* againstAnyStage(
        (stageRemote) => {
          return stageRemote.api;
        },
        () => {
          return answered(200, session.api);
        },
      );

      assert.deepStrictEqual(bodiesOf(requests), [stageCallOf('GetApi', {})]);
      assert.deepStrictEqual(result, {
        version: STAGE_API_VERSION,
        webSocketMessages: [SUBSCRIBE_MESSAGE, UNSUBSCRIBE_MESSAGE, STORE_DRAWINGS_MESSAGE],
      });
    });
  });

  it.effect('fails with RemoteAnswerUnreadable where the API’s version is no whole number from 1', () => {
    return Effect.gen(function* () {
      const { result } = yield* againstAnyStage(
        (stageRemote) => {
          return Effect.result(stageRemote.api);
        },
        () => {
          return answered(200, {
            ReturnValue: {
              Version: 0,
              WebSocketMessages: [],
            },
          });
        },
      );

      assertFailure(
        result,
        RemoteAnswerUnreadable.make({
          message: String.concat('Remote Control answered GetApi with a body the client cannot read: ', unexpectedAt(['ReturnValue', 'Version'], '1 or more')),
        }),
      );
    });
  });
});
