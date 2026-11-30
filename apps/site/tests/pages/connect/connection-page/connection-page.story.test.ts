import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { REMOVED_NOTICE } from '#src/features/connections/model/connection-view.ts';
import { ConnectionPageMessage } from '#src/pages/connect/connection-page/connection-page-messages.ts';
import { ConnectionPageNoDeps, ConnectKey, Disconnect } from '#src/pages/connect/connection-page/connection-page.ts';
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
        .expectExact(ConnectKey)
        .send(submitted(''))
        .send(ConnectionPageMessage.SubmittedDisconnect())
        .expectExact(ConnectKey);

      assert.deepStrictEqual(story.model, {
        busy: true,
        notice: Option.none(),
        submittedKeys: 1,
      });
      story.resolve(
        ConnectKey,
        ConnectionPageMessage.SucceededConnectKey({
          state: {
            connected: true,
          },
        }),
      );
    });
  });

  it.effect('removes the key with its own Command, and shows the confirmation of its answer', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(ConnectionPageNoDeps, {});

      story
        .loaded('status', {
          connected: true,
        })
        .send(ConnectionPageMessage.SubmittedDisconnect())
        .expectExact(Disconnect);
      story.resolve(
        Disconnect,
        ConnectionPageMessage.SucceededDisconnect({
          state: {
            connected: false,
          },
        }),
      );

      assert.deepStrictEqual(story.model, {
        busy: false,
        notice: Option.some({
          failed: false,
          message: REMOVED_NOTICE,
        }),
        submittedKeys: 0,
      });
    });
  });

  it.effect('shows the message of a key that failed to connect and stops being busy', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(ConnectionPageNoDeps, {});

      story
        .loaded('status', {
          connected: false,
        })
        .send(submitted(TEST_KEY))
        .expectExact(ConnectKey);
      story.resolve(
        ConnectKey,
        ConnectionPageMessage.FailedConnectKey({
          message: 'The key was refused',
        }),
      );

      assert.deepStrictEqual(story.model, {
        busy: false,
        notice: Option.some({
          failed: true,
          message: 'The key was refused',
        }),
        submittedKeys: 1,
      });
    });
  });
});
