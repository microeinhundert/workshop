// @vitest-environment happy-dom
import { describe, it } from '@effect/vitest';
import { Effect, Exit } from 'effect';
import { createElement } from 'remix/component';
import { expect } from 'vite-plus/test';

import { type ComponentView, interact, renderScoped } from '#tests/helpers/component-views.ts';
import { stubStudioWorker } from '#tests/helpers/worker-rpc-stub.ts';
import { INVALID_KEY_NOTICE } from '@/features/connections/model/connection-view';
import { Connection } from '@/features/connections/ui/connection';
import { OperationError } from '@/shared/model/studio-failures';

/**
 * The Worker behind the page's Studio RPCs.
 */
const WORKER = stubStudioWorker();

/**
 * The Studio failure the Worker answers a connection with when BFL could not check the key.
 */
const UNVERIFIED = OperationError.make({ message: 'BFL could not verify the key.' });

/**
 * Renders the connection page without a saved key, for the rest of the test.
 */
const renderConnection = () => {
  return renderScoped(createElement(Connection, { notice: { connected: false, failed: false, message: '' } }));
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
      current.$('#connection-form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    },
    (current) => {
      return current.$('#status')?.dataset.state === 'error';
    },
  );
};

describe('Connecting a key', () => {
  it.live('rejects a form without a key on the page without calling the Worker', () => {
    return Effect.gen(function* () {
      WORKER.serve({});
      const view = yield* renderConnection();
      view.$('#key')?.remove();
      yield* submitKeyForm(view);
      expect([noticeOf(view), WORKER.called()]).toStrictEqual([[INVALID_KEY_NOTICE, 'error'], []]);
    });
  });

  it.live('shows why the change failed and keeps the page usable', () => {
    return Effect.gen(function* () {
      WORKER.serve({ Connect: Exit.fail(UNVERIFIED) });
      const view = yield* renderConnection();
      yield* submitKeyForm(view);
      expect([noticeOf(view), view.$('#connect')?.hasAttribute('disabled')]).toStrictEqual([[UNVERIFIED.message, 'error'], false]);
    });
  });
});
