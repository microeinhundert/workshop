import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { CONNECTING, ConnectionOutcomeSchema, DISCONNECTING, ERASING, isChanging, NO_CHANGE } from '#src/features/connections/model/connection-view.ts';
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
        change: CONNECTING,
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
        change: NO_CHANGE,
        notice: Option.some(ConnectionOutcomeSchema.cases.Removed.make({})),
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

      assert.deepStrictEqual(story.model.notice, Option.some(ConnectionOutcomeSchema.cases.Erased.make({})));
    });
  });

  it.effect('stays busy with a key connection in flight when the erasure ends, and ignores a disconnect', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(ConnectionPageNoDeps, {});

      story
        .loaded('status', {
          connected: true,
        })
        .send(submitted(TEST_KEY))
        .send(ConnectionPageMessage.SucceededErase())
        .send(ConnectionPageMessage.SubmittedDisconnect())
        .expectExact(ConnectKey);

      assert.isTrue(isChanging(story.model.change));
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

  it.effect('ignores a key and a disconnect while the erasure runs, and is idle again once it ends', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(ConnectionPageNoDeps, {});

      story
        .loaded('status', {
          connected: true,
        })
        .send(ConnectionPageMessage.StartedErase())
        .send(submitted(TEST_KEY))
        .send(ConnectionPageMessage.SubmittedDisconnect());

      assert.deepStrictEqual(story.model.change, ERASING);

      story.send(ConnectionPageMessage.EndedErase());

      assert.deepStrictEqual(story.model.change, NO_CHANGE);
    });
  });

  it.effect('ignores an erasure that starts while a key connection runs, and shows both outcomes once each ended', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(ConnectionPageNoDeps, {});

      story
        .loaded('status', {
          connected: false,
        })
        .send(submitted(TEST_KEY))
        .expectExact(ConnectKey)
        .send(ConnectionPageMessage.StartedErase());

      assert.deepStrictEqual(story.model.change, CONNECTING);

      story
        .resolve(
          ConnectKey,
          ConnectionPageMessage.SucceededConnectKey({
            state: {
              connected: true,
            },
          }),
        )
        .send(ConnectionPageMessage.SucceededErase());

      assert.deepStrictEqual([story.model.change, story.model.notice], [NO_CHANGE, Option.some(ConnectionOutcomeSchema.cases.Erased.make({}))]);
    });
  });

  it.effect('ignores an erasure that starts while the saved key is removed', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(ConnectionPageNoDeps, {});

      story
        .loaded('status', {
          connected: true,
        })
        .send(ConnectionPageMessage.SubmittedDisconnect())
        .expectExact(Disconnect)
        .send(ConnectionPageMessage.StartedErase());

      assert.deepStrictEqual(story.model.change, DISCONNECTING);
      story.resolve(
        Disconnect,
        ConnectionPageMessage.SucceededDisconnect({
          state: {
            connected: false,
          },
        }),
      );
    });
  });

  it.effect('shows the confirmation of an erasure and is idle once it succeeded', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(ConnectionPageNoDeps, {});

      story
        .loaded('status', {
          connected: false,
        })
        .send(ConnectionPageMessage.StartedErase())
        .send(ConnectionPageMessage.SucceededErase());

      assert.deepStrictEqual([story.model.change, story.model.notice], [NO_CHANGE, Option.some(ConnectionOutcomeSchema.cases.Erased.make({}))]);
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

      assert.deepStrictEqual([rejected.rejection, rejected.notice, rejected.change], [Option.some('Enter a valid BFL key'), Option.none(), NO_CHANGE]);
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
        change: NO_CHANGE,
        notice: Option.some(
          ConnectionOutcomeSchema.cases.Failed.make({
            message: 'Studio could not remove the key',
          }),
        ),
        rejection: Option.none(),
      });
    });
  });
});
