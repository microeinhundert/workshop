import { Command, type MessageLog, UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { HtmlLocator, HtmlPlay } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Layer, Option, Predicate, Redacted, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { SetConnection } from '#src/features/connections/client/connection-commands.ts';
import { ConnectionStatus } from '#src/features/connections/client/connection-queries.ts';
import { type CallFailure, callFailureMessage } from '#src/shared/model/call-failure.ts';
import { fixtureClientLayer } from '#tests/helpers/studio-client-layer.ts';

/**
 * What the harness is told: a press of one of its buttons, and how the command it issued ended.
 */
const HarnessMessage = UiSchema.TaggedEnum({
  ClickedConnect: {
    key: Schema.String,
  },
  ClickedConnectThenDisconnect: {},
  ClickedDisconnect: {},
  Failed: {
    message: Schema.String,
  },
  Succeeded: {},
});

/**
 * How a connection command ended, as the harness shows it.
 */
const settled = Command.match({
  onFailure: (failure: CallFailure) => {
    return HarnessMessage.Failed({
      message: callFailureMessage(failure),
    });
  },
  onSuccess: () => {
    return HarnessMessage.Succeeded();
  },
});

/**
 * A key the fixture Worker accepts.
 */
const VALID_KEY = 'bfl-test-private-key';

/**
 * The command that connects `key`.
 */
const connect = (key: string) => {
  return SetConnection.make({
    key: Redacted.make(key),
  }).pipe(settled);
};

/**
 * The command that removes the saved key.
 */
const disconnect = () => {
  return SetConnection.make().pipe(settled);
};

/**
 * A component that connects and disconnects and shows the connection status query, which each command writes with
 * the state it answers with instead of fetching it again.
 */
const ConnectionHarness = Html.component({
  message: HarnessMessage,
  model: Schema.Struct({
    answer: Schema.String,
  }),
  name: 'ConnectionHarness',
  queries: {
    status: {
      args: () => {
        return {};
      },
      query: ConnectionStatus,
    },
  },
}).make({
  init: () => {
    return {
      answer: '',
    };
  },
  update: ($, message) => {
    return HarnessMessage.match(message, {
      ClickedConnect: ({ key }) => {
        return $.run(connect(key));
      },
      ClickedConnectThenDisconnect: () => {
        return $.run(connect(VALID_KEY), disconnect());
      },
      ClickedDisconnect: () => {
        return $.run(disconnect());
      },
      Failed: ({ message: failure }) => {
        return {
          answer: failure,
        };
      },
      Succeeded: () => {
        return {
          answer: 'done',
        };
      },
    });
  },
  view: (h, model) => {
    const status = Option.match(AsyncResult.value(h.queries.status), {
      onNone: () => {
        return 'loading';
      },
      onSome: ({ connected }) => {
        if (!connected) {
          return 'not connected';
        }

        return 'connected';
      },
    });

    return h.div(
      h.p.attr('data-testid', 'status').children(status),
      h.output.children(model.answer),
      h.button
        .on(
          'click',
          HarnessMessage.ClickedConnect({
            key: VALID_KEY,
          }),
        )
        .children('Connect the key'),
      h.button
        .on(
          'click',
          HarnessMessage.ClickedConnect({
            key: 'short',
          }),
        )
        .children('Connect a short key'),
      h.button.on('click', HarnessMessage.ClickedDisconnect()).children('Disconnect'),
      h.button.on('click', HarnessMessage.ClickedConnectThenDisconnect()).children('Choose twice'),
    );
  },
});

/**
 * The connection command and status query over the fixture Worker, on the test host.
 */
const harnessLayer = SetConnection.layer.pipe(Layer.provideMerge(ConnectionStatus.layer), Layer.provideMerge(fixtureClientLayer), Layer.provideMerge(TestHost.layer()));

/**
 * The connection status the harness shows.
 */
const STATUS = Locator.testId('status');

/**
 * How the harness's last command ended.
 */
const ANSWER = HtmlLocator.role('status');

/**
 * How many fetches a play's log records.
 */
const fetchesOf = (log: readonly MessageLog.Entry[]) => {
  return Array.filter(log, Predicate.isTagged('FetchStarted')).length;
};

layer(harnessLayer, {
  buildPerTest: true,
})('Connection commands', (it) => {
  it.effect('connects and disconnects, writing each answer into the status without refetching it', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ConnectionHarness, {});
      yield* play.expect(STATUS).toHaveText('not connected');

      yield* play.click('Connect the key');
      yield* play.expect(ANSWER).toHaveText('done');
      yield* play.expect(STATUS).toHaveText('connected');

      yield* play.click('Disconnect');
      yield* play.expect(STATUS).toHaveText('not connected');

      assert.strictEqual(fetchesOf(play.root.log()), 1);
    });
  });

  it.effect('saves the last of two choices issued at once', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ConnectionHarness, {});
      yield* play.expect(STATUS).toHaveText('not connected');

      yield* play.click('Choose twice');

      yield* play.expect(ANSWER).toHaveText('done');
      yield* play.expect(STATUS).toHaveText('not connected');
    });
  });

  it.effect('maps a rejected key to the failure’s copy', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ConnectionHarness, {});

      yield* play.click('Connect a short key');

      yield* play.expect(ANSWER).toHaveText('Enter a valid BFL key');
      yield* play.expect(STATUS).toHaveText('not connected');
    });
  });

  it('keeps the key out of the arguments it logs and covers its write of the status', () => {
    const connecting = SetConnection.make({
      key: Redacted.make(VALID_KEY),
    });

    assert.isTrue(Predicate.hasProperty(connecting.args, 'key') && Redacted.isRedacted(connecting.args.key));
    assert.deepStrictEqual([connecting.invalidates, SetConnection.make().invalidates], [[ConnectionStatus], [ConnectionStatus]]);
    assert.isDefined(connecting.writes);
    assert.strictEqual(connecting.mode, 'queue');
  });
});
