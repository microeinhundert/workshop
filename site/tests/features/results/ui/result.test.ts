// @vitest-environment happy-dom
import { describe, it } from '@effect/vitest';
import { Array, Effect, Exit, Option, String } from 'effect';
import { createElement } from 'remix/component';
import { expect } from 'vite-plus/test';

import { generationRef } from '#tests/helpers/addresses.ts';
import { type ComponentView, quiet, renderScoped, settled } from '#tests/helpers/component-views.ts';
import { finishedResult } from '#tests/helpers/page-views.ts';
import { stubStudioWorker } from '#tests/helpers/worker-rpc-stub.ts';
import { Result } from '@/features/results/ui/result';
import { NotFoundError } from '@/shared/model/studio-failures';
import { resultInfoQuery } from '@/shared/rpc/studio-queries';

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
const attributeOf = (view: ComponentView, selector: string, name: string) => {
  return Option.fromNullishOr(view.$(selector)?.getAttribute(name));
};

describe('Result page', () => {
  it.live('downloads the original from the URL the server presented', () => {
    return Effect.gen(function* () {
      WORKER.serve({});
      const address = generationRef('draft', 'saved-result');
      const info = finishedResult(address);
      const view = yield* renderScoped(createElement(Result, { address, hydration: resultInfoQuery.seed(address, info) }));
      yield* settled(() => {
        return view.$('a[download]') !== null;
      });
      yield* quiet(() => {
        return Array.isReadonlyArrayNonEmpty(WORKER.called());
      });
      expect([attributeOf(view, 'a[download]', 'href'), Option.map(Option.fromNullishOr(view.$('a[download]')?.textContent), String.trim), attributeOf(view, 'main a', 'href'), WORKER.called()]).toStrictEqual([
        Option.some(info.downloadUrl),
        Option.some('Download PNG'),
        Option.some('/generations'),
        [],
      ]);
    });
  });

  it.live('reports why the generation could not be loaded inside the page', () => {
    return Effect.gen(function* () {
      WORKER.serve({ ResultInfo: Exit.fail(GONE) });
      const address = generationRef('draft', 'missing-result');
      const view = yield* renderScoped(createElement(Result, { address, hydration: [] }));
      yield* settled(() => {
        return view.$('#page-notice')?.textContent === GONE.message;
      });
      expect([view.$('#page-notice')?.textContent, view.$('a[download]'), view.$('footer') !== null]).toStrictEqual([GONE.message, null, true]);
    });
  });
});
