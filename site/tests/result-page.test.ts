// @vitest-environment happy-dom
import { describe, it } from '@effect/vitest';
import { Effect, Exit, Option, String } from 'effect';
import { createElement } from 'remix/component';
import { render } from 'remix/component/test';
import { expect } from 'vite-plus/test';

import { Result } from '@/features/results/ui/result';
import { NotFoundError } from '@/shared/model/errors';
import { resultInfoQuery } from '@/shared/rpc/studio-client';

import { finishedResult } from './helpers/page-views.ts';
import { stubStudioWorker } from './helpers/studio-worker-stub.ts';

/**
 * The Worker behind the page's Studio RPCs.
 */
const WORKER = stubStudioWorker();

/**
 * The Studio failure the Worker answers with when the generation no longer exists.
 */
const GONE = NotFoundError.make({ message: 'This generation no longer exists.' });

/**
 * The value of an attribute of the first element matching a selector.
 */
const attributeOf = (view: ReturnType<typeof render>, selector: string, name: string) => {
  return Option.fromNullishOr(view.$(selector)?.getAttribute(name));
};

describe('Result page', () => {
  it.live('downloads the original from the URL the server presented', () => {
    return Effect.gen(function* () {
      WORKER.serve({});
      const address = { draft_id: 'draft', request_id: 'saved-result' };
      const info = finishedResult(address);
      const view = render(createElement(Result, { address, hydration: resultInfoQuery.seed(address, info) }));
      yield* Effect.sleep('20 millis');
      expect([attributeOf(view, 'a[download]', 'href'), Option.map(Option.fromNullishOr(view.$('a[download]')?.textContent), String.trim), attributeOf(view, 'main a', 'href'), WORKER.called()]).toStrictEqual([
        Option.some(info.download_url),
        Option.some('Download PNG'),
        Option.some('/generations'),
        [],
      ]);
      view.cleanup();
    });
  });

  it.live('reports why the generation could not be loaded inside the page', () => {
    return Effect.gen(function* () {
      WORKER.serve({ ResultInfo: Exit.fail(GONE) });
      const address = { draft_id: 'draft', request_id: 'missing-result' };
      const view = render(createElement(Result, { address, hydration: [] }));
      yield* Effect.sleep('20 millis');
      expect([view.$('#page-notice')?.textContent, view.$('a[download]'), view.$('footer') !== null]).toStrictEqual([GONE.message, null, true]);
      view.cleanup();
    });
  });
});
