// @vitest-environment happy-dom
import { assert, describe, it } from '@effect/vitest';
import { type ComponentView, interact, renderScoped } from '@studio/test-kit/component-views.ts';
import { Effect, Exit } from 'effect';
import { createElement } from 'remix/component';

import { INVALID_KEY_NOTICE } from '#src/features/connections/model/connection-view.ts';
import { Connection } from '#src/features/connections/ui/connection/connection.remix.tsx';
import { OperationError } from '#src/shared/model/studio-failures.ts';
import { stubStudioWorker } from '#tests/helpers/worker-rpc-stub.ts';

/**
 * The Worker behind the page's Studio RPCs.
 */
const WORKER = stubStudioWorker();

/**
 * The Studio failure the Worker answers a connection with when BFL could not check the key.
 */
const UNVERIFIED = OperationError.make({
  message: 'BFL could not verify the key.',
});

/**
 * Renders the connection page without a saved key, for the rest of the test.
 */
const renderConnection = () => {
  return renderScoped(
    createElement(Connection, {
      notice: {
        connected: false,
        failed: false,
        message: '',
      },
    }),
  );
};

/**
 * The page's notice and its tone.
 */
const noticeOf = (view: ComponentView) => {
  return [view.$('#status')?.textContent, view.$('#status')?.dataset.state];
};

/**
 * Submits the key form and waits until the page reports the change as failed.
 */
const submitKeyForm = (view: ComponentView) => {
  return interact(
    view,
    (current) => {
      current.$('#connection-form')?.dispatchEvent(
        new Event('submit', {
          cancelable: true,
        }),
      );
    },
    (current) => {
      return current.$('#status')?.dataset.state === 'error';
    },
  );
};

describe('Connection page', () => {
  it.live('rejects a form without a key on the page without calling the Worker', () => {
    return Effect.gen(function* () {
      WORKER.serve({});
      const view = yield* renderConnection();
      view.$('#key')?.remove();

      yield* submitKeyForm(view);

      assert.deepStrictEqual(noticeOf(view), [INVALID_KEY_NOTICE, 'error']);
      assert.deepStrictEqual(WORKER.called(), []);
    });
  });

  it.live('shows why the change failed and keeps the page usable', () => {
    return Effect.gen(function* () {
      WORKER.serve({
        Connect: Exit.fail(UNVERIFIED),
      });
      const view = yield* renderConnection();

      yield* submitKeyForm(view);

      assert.deepStrictEqual(noticeOf(view), [UNVERIFIED.message, 'error']);
      assert.isFalse(view.$('#connect')?.hasAttribute('disabled'));
    });
  });
});
