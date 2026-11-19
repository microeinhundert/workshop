// @vitest-environment happy-dom
import { describe, it } from '@effect/vitest';
import { Effect, Exit } from 'effect';
import { createElement } from 'remix/component';
import { render } from 'remix/component/test';
import { expect } from 'vite-plus/test';

import { INVALID_KEY_NOTICE } from '@/features/connections/model/connection-display';
import { Connection } from '@/features/connections/ui/connection';
import { OperationError } from '@/shared/model/errors';

import { stubStudioWorker } from './helpers/studio-worker-stub.ts';

/**
 * The Worker behind the page's Studio RPCs.
 */
const WORKER = stubStudioWorker();

/**
 * The Studio failure the Worker answers a connection with when BFL could not check the key.
 */
const UNVERIFIED = OperationError.make({ message: 'BFL could not verify the key.' });

/**
 * Renders the connection page without a saved key.
 */
const renderConnection = () => {
  return render(createElement(Connection, { notice: { connected: false, failed: false, message: '' } }));
};

/**
 * Submits the key form and lets the change it starts settle.
 */
const submitKeyForm = Effect.fnUntraced(function* (view: ReturnType<typeof render>) {
  yield* Effect.promise(() => {
    return view.act(() => {
      view.$('#connection-form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    });
  });
  yield* Effect.sleep('20 millis');
});

/**
 * The page's notice and its tone.
 */
const noticeOf = (view: ReturnType<typeof render>) => {
  return [view.$('#status')?.textContent, view.$('#status')?.dataset.state];
};

describe('Connecting a key', () => {
  it.live('rejects a form without a key on the page without calling the Worker', () => {
    return Effect.gen(function* () {
      WORKER.serve({});
      const view = renderConnection();
      view.$('#key')?.remove();
      yield* submitKeyForm(view);
      expect([noticeOf(view), WORKER.called()]).toStrictEqual([[INVALID_KEY_NOTICE, 'error'], []]);
      view.cleanup();
    });
  });

  it.live('shows why the change failed and keeps the page usable', () => {
    return Effect.gen(function* () {
      WORKER.serve({ Connect: Exit.fail(UNVERIFIED) });
      const view = renderConnection();
      yield* submitKeyForm(view);
      expect([noticeOf(view), view.$('#connect')?.hasAttribute('disabled')]).toStrictEqual([[UNVERIFIED.message, 'error'], false]);
      view.cleanup();
    });
  });
});
