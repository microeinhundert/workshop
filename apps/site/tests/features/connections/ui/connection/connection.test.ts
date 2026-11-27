// @vitest-environment happy-dom
import { Component, type MessageLog } from '@effect/ui';
import { HtmlLocator, HtmlPlay, HtmlScene, ssr } from '@effect/ui/html/testing';
import { Locator, Story, TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/accessibility.ts';
import { Array, Effect, Layer, Option, Predicate, Redacted, Schema } from 'effect';

import { ConnectionStatus } from '#src/features/connections/client/connection-queries.ts';
import { CONNECTED_NOTICE, INVALID_KEY_NOTICE, REMOVED_NOTICE } from '#src/features/connections/model/connection-view.ts';
import { ClearKeyForm } from '#src/features/connections/ui/connection-key-form/connection-key-form.ts';
import { ConnectionPage, ConnectionPageMessage, ConnectionPageModel, ConnectionPageNoDeps, SetConnection } from '#src/features/connections/ui/connection/connection.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';
import { fixtureClientLayer } from '#tests/helpers/studio-client-layer.ts';

/**
 * A key the fixture Worker accepts.
 */
const VALID_KEY = 'bfl-test-private-key';

/**
 * The connection page with its status query answered by the given fetch and its changes saved by the fixture Worker.
 */
const pageWithStatus = (fetch: Effect.Effect<typeof ConnectionStatus.success.Type, OperationError>) => {
  return ConnectionPageNoDeps.pipe(
    Component.provide([
      ConnectionStatus.toLayer(
        Effect.succeed(() => {
          return fetch;
        }),
      ),
      SetConnection.layer,
    ]),
  );
};

/**
 * The connection page whose changes never end, so it stays busy once a form is submitted.
 */
const pageNeverSaving = ConnectionPageNoDeps.pipe(
  Component.provide([
    ConnectionStatus.layer,
    SetConnection.toLayer(
      Effect.succeed(() => {
        return Effect.never;
      }),
    ),
  ]),
);

/**
 * The page's latest notice.
 */
const NOTICE = Locator.attr('id', 'status');

/**
 * The connection state pill.
 */
const STATE = Locator.attr('id', 'connection-state');

/**
 * The key form's submit button.
 */
const CONNECT = Locator.attr('id', 'connect');

/**
 * The key form.
 */
const KEY_FORM = Locator.attr('id', 'connection-form');

/**
 * The key field.
 */
const KEY = HtmlLocator.label('API key');

/**
 * The form that removes the saved key.
 */
const DISCONNECT_FORM = Locator.inside(Locator.attr('id', 'disconnect-row'), Locator.tag('form'));

/**
 * The card while its status loads.
 */
const BUSY = Locator.attr('aria-busy', 'true');

/**
 * How many fetches a play's log records.
 */
const fetchesOf = (log: readonly MessageLog.Entry[]) => {
  return Array.filter(log, Predicate.isTagged('FetchStarted')).length;
};

/**
 * The message the key form sends with the given key. The key field has no input handler, since only the form's submit
 * reads it, so a play sends the submitted key the way the form does.
 */
const submitted = (key: string) => {
  return ConnectionPageMessage.SubmittedKey({
    key: Redacted.make(key),
  });
};

layer(fixtureClientLayer.pipe(Layer.provideMerge(TestHost.layer())), {
  buildPerTest: true,
})('Connection page', (it) => {
  it.effect('announces the loading connection over the stand-in card', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(pageWithStatus(Effect.never), {});

      yield* play.expect(BUSY).toExist();
      yield* play.expect(Locator.text('Loading connection')).toExist();
      yield* play.expect(STATE).toHaveText('Not connected');
    });
  });

  it.effect('shows the loaded connection with its key form', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ConnectionPage, {});

      yield* play.expect(STATE).toHaveText('Not connected');
      yield* play.expect(CONNECT).toHaveText('Connect BFL');
      yield* play.expect(NOTICE).toHaveText('');
      yield* play.expect(BUSY).toBeAbsent();
      yield* play.expect(DISCONNECT_FORM).toBeAbsent();
      assert.strictEqual(play.root.head().title, 'Connection');
    });
  });

  it.effect('connects a key, then removes it, writing each answer into the status without fetching it again', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ConnectionPage, {});
      yield* play.expect(STATE).toHaveText('Not connected');

      play.root.send(submitted(VALID_KEY));

      yield* play.expect(NOTICE).toHaveText(CONNECTED_NOTICE);
      yield* play.expect(NOTICE).toHaveAttribute('data-state', 'success');
      yield* play.expect(STATE).toHaveText('Connected');
      yield* play.expect(CONNECT).toHaveText('Update connection');

      yield* play.submit(DISCONNECT_FORM);

      yield* play.expect(NOTICE).toHaveText(REMOVED_NOTICE);
      yield* play.expect(STATE).toHaveText('Not connected');
      assert.strictEqual(fetchesOf(play.root.log()), 1);
    });
  });

  it.effect('shows why the Worker rejected a key and keeps the connection', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ConnectionPage, {});
      yield* play.expect(STATE).toHaveText('Not connected');

      play.root.send(submitted('short'));

      yield* play.expect(NOTICE).toHaveText('Enter a valid BFL key');
      yield* play.expect(NOTICE).toHaveAttribute('data-state', 'error');
      yield* play.expect(STATE).toHaveText('Not connected');
    });
  });

  it.effect('asks for a valid key when the form is submitted empty, without calling the Worker', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ConnectionPage, {});
      yield* play.expect(STATE).toHaveText('Not connected');

      yield* play.submit(KEY_FORM);

      yield* play.expect(NOTICE).toHaveText(INVALID_KEY_NOTICE);
      assert.isFalse(Array.some(play.root.log(), Predicate.isTagged('CommandStarted')));
    });
  });

  it.effect('disables the key form and shows the verification while a key is verified', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(pageNeverSaving, {});
      yield* play.expect(STATE).toHaveText('Not connected');

      play.root.send(submitted(VALID_KEY));

      yield* play.expect(CONNECT).toHaveText('Verifying…');
      yield* play.expect(CONNECT).toBeDisabled();
      yield* play.expect(KEY).toBeDisabled();
    });
  });

  it.effect('confirms the change its notice names after a submission without JavaScript', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ConnectionPage, {
        notice: 'removed',
      });

      yield* play.expect(NOTICE).toHaveText(REMOVED_NOTICE);
      yield* play.expect(NOTICE).toHaveAttribute('data-state', 'success');
    });
  });

  it.effect('shows nothing for a notice it does not know', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ConnectionPage, {
        notice: 'unknown',
      });

      yield* play.expect(NOTICE).toHaveText('');
    });
  });

  it.effect('shows the failure the server answered a key posted without JavaScript with', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ConnectionPage, {
        rejection: 'Enter a valid BFL key',
      });

      yield* play.expect(NOTICE).toHaveText('Enter a valid BFL key');
      yield* play.expect(NOTICE).toHaveAttribute('data-state', 'error');
    });
  });

  it.effect('shows why the connection status could not be loaded, with the card live', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(
        pageWithStatus(
          Effect.fail(
            OperationError.make({
              message: 'Studio could not read the connection',
            }),
          ),
        ),
        {},
      );

      yield* play.expect(NOTICE).toHaveText('Studio could not read the connection');
      yield* play.expect(NOTICE).toHaveAttribute('data-state', 'error');
      yield* play.expect(BUSY).toBeAbsent();
    });
  });

  it.effect('posts its forms to the server, which answers them without JavaScript', () => {
    return Effect.gen(function* () {
      const page = yield* ssr(ConnectionPage, {});

      const forms = page.container.querySelectorAll('form');

      assert.deepStrictEqual(
        Array.map(Array.fromIterable(forms), (form) => {
          return [form.getAttribute('action'), form.getAttribute('method')];
        }),
        [['/actions/connection', 'post']],
      );
    });
  });

  it.effect('passes every accessibility check, loading and loaded', () => {
    return Effect.gen(function* () {
      const loading = yield* ssr(pageWithStatus(Effect.never), {});
      const loaded = yield* ssr(ConnectionPage, {});

      const violations = [...(yield* accessibilityViolations(loading.container)), ...(yield* accessibilityViolations(loaded.container))];

      assert.deepStrictEqual(violations, []);
    });
  });

  it('keeps the key out of the arguments it logs and queues the choices', () => {
    const connecting = SetConnection.make({
      key: Redacted.make(VALID_KEY),
    });

    assert.isTrue(Predicate.hasProperty(connecting.args, 'key') && Redacted.isRedacted(connecting.args.key));
    assert.deepStrictEqual([connecting.invalidates, SetConnection.make().invalidates], [[ConnectionStatus], [ConnectionStatus]]);
    assert.strictEqual(connecting.mode, 'queue');
  });

  it.effect('ignores a key or a disconnect submitted while a change is pending, and stays busy', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(ConnectionPageNoDeps, {});

      story
        .loaded('status', {
          connected: false,
        })
        .send(submitted(VALID_KEY))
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

  it.effect('clears the key form once for each submitted key', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(ConnectionPageNoDeps, {});

      scene
        .loaded('status', {
          connected: false,
        })
        .expectMount(
          ClearKeyForm({
            submittedKeys: 0,
          }),
        )
        .submit(KEY_FORM)
        .expectMount(
          ClearKeyForm({
            submittedKeys: 1,
          }),
        );
    });
  });

  it.effect('saves the submitted keys for history without a pending change', () => {
    return Effect.gen(function* () {
      const { restore } = ConnectionPageNoDeps.definition;
      const save = yield* Effect.fromNullishOr(restore === false ? undefined : restore);

      const pending = {
        busy: true,
        notice: Option.none(),
        submittedKeys: 2,
      };

      const saved = yield* Schema.decodeUnknownEffect(ConnectionPageModel)(save(pending, {}));

      assert.deepStrictEqual([saved.busy, saved.submittedKeys], [false, 2]);
    });
  });
});
