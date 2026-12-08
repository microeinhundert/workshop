import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { REMOVED_NOTICE } from '#src/features/connections/model/connection-view.ts';
import { ERASED_NOTICE } from '#src/features/connections/model/erasure-copy.ts';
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
        rejection: Option.none(),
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
        rejection: Option.none(),
      });
    });
  });

  it.effect('shows the confirmation once the erasure tells the page that everything was erased', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(ConnectionPageNoDeps, {});

      story
        .loaded('status', {
          connected: false,
        })
        .send(ConnectionPageMessage.SucceededErase());

      assert.deepStrictEqual(
        story.model.notice,
        Option.some({
          failed: false,
          message: ERASED_NOTICE,
        }),
      );
    });
  });

  it.effect('keeps the Worker’s rejection of a key for the key form, not the notice, until a key is sent again', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(ConnectionPageNoDeps, {});

      story
        .loaded('status', {
          connected: false,
        })
        .send(submitted(TEST_KEY))
        .resolve(
          ConnectKey,
          ConnectionPageMessage.FailedConnectKey({
            message: 'Enter a valid BFL key',
          }),
        );

      const rejected = story.model;

      story.send(submitted(TEST_KEY)).expectExact(ConnectKey);

      assert.deepStrictEqual([rejected.rejection, rejected.notice, rejected.busy], [Option.some('Enter a valid BFL key'), Option.none(), false]);
      assert.deepStrictEqual(story.model.rejection, Option.none());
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

  it.effect('shows the message of a failed disconnect in the notice and stops being busy', () => {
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
        ConnectionPageMessage.FailedDisconnect({
          message: 'Studio could not remove the key',
        }),
      );

      assert.deepStrictEqual(story.model, {
        busy: false,
        notice: Option.some({
          failed: true,
          message: 'Studio could not remove the key',
        }),
        rejection: Option.none(),
      });
    });
  });
});
