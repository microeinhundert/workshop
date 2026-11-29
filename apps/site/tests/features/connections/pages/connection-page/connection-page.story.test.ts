import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { CONNECTED_NOTICE } from '#src/features/connections/model/connection-view.ts';
import { ConnectionPageMessage } from '#src/features/connections/pages/connection-page/connection-page-messages.ts';
import { ConnectionPageNoDeps, SetConnection } from '#src/features/connections/pages/connection-page/connection-page.ts';
import { submitted } from '#tests/helpers/connection-harness.ts';
import { TEST_KEY } from '#tests/helpers/studio-network.ts';

describe('Connection page story', () => {
  it.effect('ignores a key or a disconnect submitted while a change is pending, and stays busy', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(ConnectionPageNoDeps, {});

      story
        .loaded('status', {
          connected: false,
        })
        .send(submitted(TEST_KEY))
        .expectExact(SetConnection)
        .send(submitted(''))
        .send(ConnectionPageMessage.SubmittedDisconnect())
        .expectExact(SetConnection);

      assert.deepStrictEqual(story.model, {
        busy: true,
        notice: Option.none(),
        submittedKeys: 1,
      });
      story.resolve(
        SetConnection,
        ConnectionPageMessage.SucceededSetConnection({
          confirmation: CONNECTED_NOTICE,
          state: {
            connected: true,
          },
        }),
      );
    });
  });
});
