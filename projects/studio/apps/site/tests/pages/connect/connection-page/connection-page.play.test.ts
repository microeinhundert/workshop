// @vitest-environment happy-dom

import { Component, type MessageLog } from '@effect/ui';
import { HtmlLocator, HtmlPlay } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { inertHtmlHost } from '@microeinhundert/test-kit/views';
import { Array, Effect, Function, Layer, pipe, Predicate, String } from 'effect';

import { ConnectionStatus } from '#src/features/connections/client/connection-queries.ts';
import { ERASED_NOTICE } from '#src/features/connections/model/erasure-copy.ts';
import { SHORT_KEY_MESSAGE } from '#src/features/connections/model/connection-request.ts';
import { CONNECTED_NOTICE, INVALID_KEY_NOTICE, MISSING_KEY_NOTICE, REMOVED_NOTICE } from '#src/features/connections/model/connection-view.ts';
import { ConnectionPage, ConnectionPageNoDeps, ConnectKey, Disconnect } from '#src/pages/connect/connection-page/connection-page.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';
import { pageWithStatus } from '#tests/helpers/connection-fixtures.ts';
import { KEY_FORM, submitted } from '#tests/helpers/connection-harness.ts';
import { settledRuns } from '#tests/helpers/settled-runs.ts';
import { fixtureClientLayer } from '#tests/helpers/studio-client-layer.ts';
import { TEST_KEY } from '#tests/helpers/studio-network.ts';

/**
 * The connection page whose changes never end, so it stays busy once a form is submitted.
 */
const pageNeverSaving = ConnectionPageNoDeps.pipe(Component.provide([ConnectionStatus.layer, ConnectKey.toLayer(Effect.never.pipe(Function.constant, Effect.succeed)), Disconnect.toLayer(Effect.never.pipe(Function.constant, Effect.succeed))]));

/**
 * The button that opens the erasure dialog.
 */
const ERASE = Locator.attr('id', 'erase-all');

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
 * The key field.
 */
const KEY = HtmlLocator.label('API key');

/**
 * The error of the key field.
 */
const ALERT = HtmlLocator.role('alert');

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
 * The page calls the fixture Worker over HTTP, Promise work outside the test scheduler, so a case settles until every
 * load and command has answered (`settledRuns`) before it checks the page.
 */
layer(fixtureClientLayer.pipe(Layer.provideMerge(inertHtmlHost), Layer.provideMerge(TestHost.layer())), {
  buildPerTest: true,
})('Connection page play', (it) => {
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
      yield* settledRuns(play.root.pending);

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
      yield* settledRuns(play.root.pending);
      yield* play.expect(STATE).toHaveText('Not connected');

      play.root.send(submitted(TEST_KEY));
      yield* settledRuns(play.root.pending);

      yield* play.expect(NOTICE).toHaveText(CONNECTED_NOTICE);
      yield* play.expect(NOTICE).toHaveAttribute('data-state', 'success');
      yield* play.expect(STATE).toHaveText('Connected');
      yield* play.expect(CONNECT).toHaveText('Update connection');

      yield* play.submit(DISCONNECT_FORM);
      yield* settledRuns(play.root.pending);

      yield* play.expect(NOTICE).toHaveText(REMOVED_NOTICE);
      yield* play.expect(STATE).toHaveText('Not connected');
      assert.strictEqual(fetchesOf(play.root.log()), 1);
    });
  });

  it.effect('shows why the Worker rejected a key and keeps the connection', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ConnectionPage, {});
      yield* settledRuns(play.root.pending);
      yield* play.expect(STATE).toHaveText('Not connected');

      play.root.send(submitted('short'));
      yield* settledRuns(play.root.pending);

      yield* play.expect(KEY).toHaveAttribute('aria-invalid', 'true');
      yield* play.expect(ALERT).toHaveText(SHORT_KEY_MESSAGE);
      yield* play.expect(NOTICE).toHaveText('');
      yield* play.expect(STATE).toHaveText('Not connected');
    });
  });

  it.effect('asks for a valid key on the field when the form is submitted empty, without calling the Worker', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ConnectionPage, {});
      yield* settledRuns(play.root.pending);
      yield* play.expect(STATE).toHaveText('Not connected');

      yield* play.submit(KEY_FORM);

      yield* play.expect(ALERT).toHaveText(MISSING_KEY_NOTICE);
      yield* play.expect(KEY).toHaveAttribute('aria-invalid', 'true');
      assert.isFalse(
        Array.some(play.root.log(), (entry) => {
          return Predicate.isTagged(entry, 'CommandStarted') && pipe(entry.name, String.endsWith('ConnectKey'));
        }),
      );
    });
  });

  it.effect('disables the key form and shows the verification while a key is verified', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(pageNeverSaving, {});
      yield* settledRuns(play.root.pending);
      yield* play.expect(STATE).toHaveText('Not connected');

      play.root.send(submitted(TEST_KEY));

      yield* play.expect(CONNECT).toHaveText('Verifying…');
      yield* play.expect(CONNECT).toBeDisabled();
      yield* play.expect(KEY).toBeDisabled();
    });
  });

  it.effect('turns the erasure off while a key is verified', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(pageNeverSaving, {});
      yield* settledRuns(play.root.pending);

      yield* play.expect(ERASE).toBeDisabled(false);
      play.root.send(submitted(TEST_KEY));

      yield* play.expect(ERASE).toBeDisabled();
    });
  });

  it.effect('erases everything through its card, shows the confirmation and leaves the key form live', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ConnectionPage, {});
      yield* settledRuns(play.root.pending);

      yield* play.click(ERASE);
      yield* play.click(Locator.attr('id', 'confirm'));

      yield* settledRuns(play.root.pending);

      yield* play.expect(NOTICE).toHaveText(ERASED_NOTICE);
      yield* play.expect(CONNECT).toBeDisabled(false);
    });
  });

  it.effect('confirms the change its notice names after a submission without JavaScript', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ConnectionPage, {
        initialNotice: 'removed',
      });

      yield* settledRuns(play.root.pending);

      yield* play.expect(NOTICE).toHaveText(REMOVED_NOTICE);
      yield* play.expect(NOTICE).toHaveAttribute('data-state', 'success');
    });
  });

  it.effect('shows nothing for a notice it does not know', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ConnectionPage, {
        initialNotice: 'unknown',
      });

      yield* settledRuns(play.root.pending);

      yield* play.expect(NOTICE).toHaveText('');
    });
  });

  it.effect('shows the failure the server answered a key posted without JavaScript with', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ConnectionPage, {
        initialRejection: INVALID_KEY_NOTICE,
      });

      yield* settledRuns(play.root.pending);

      yield* play.expect(KEY).toHaveAttribute('aria-invalid', 'true');
      yield* play.expect(ALERT).toHaveText(INVALID_KEY_NOTICE);
      yield* play.expect(NOTICE).toHaveText('');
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
});
