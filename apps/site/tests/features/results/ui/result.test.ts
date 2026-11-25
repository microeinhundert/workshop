// @vitest-environment happy-dom
import { assert, describe, it } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { type ComponentView, quiet, renderScoped, settled } from '@studio/test-kit/component-views.ts';
import { Array, Effect, Exit, Option } from 'effect';
import { createElement } from 'remix/component';

import { Result } from '#src/features/results/ui/result.tsx';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';
import { resultInfoQuery } from '#src/shared/rpc/client/studio-queries.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { finishedResult } from '#tests/helpers/page-views.ts';
import { stubStudioWorker } from '#tests/helpers/worker-rpc-stub.ts';

/**
 * The Worker behind the page's Studio RPCs.
 */
const WORKER = stubStudioWorker();

/**
 * The Studio failure the Worker answers with when the generation no longer exists.
 */
const GONE = NotFoundError.make({
  message: 'This generation no longer exists.',
});

/**
 * The value of an attribute of the first element matching a selector.
 */
const attributeOf = (view: ComponentView, selector: string, name: string) => {
  return Option.fromNullishOr(view.$(selector)?.getAttribute(name));
};

describe('Result page', () => {
  it.live('shows the image full screen with its actions and the way back to the library, without calling the Worker', () => {
    return Effect.gen(function* () {
      WORKER.serve({});
      const address = generationRef('draft', 'saved-result');
      const info = finishedResult(address);

      const view = yield* renderScoped(
        createElement(Result, {
          address,
          hydration: resultInfoQuery.seed(address, info),
        }),
      );

      yield* settled(() => {
        return view.$('[aria-roledescription="slide"]') !== null;
      });
      yield* quiet(() => {
        return Array.isReadonlyArrayNonEmpty(WORKER.called());
      });

      assertSome(attributeOf(view, '[aria-roledescription="slide"] img[alt="Generated image"]', 'src'), info.previewUrl);
      assertSome(attributeOf(view, 'a[aria-label="Back"]', 'href'), '/library');
      assert.isNotNull(view.$('button[aria-label="Add to favorites"]'));
      assert.isNotNull(view.$('summary[aria-label="Details"]'));
      assert.isNotNull(view.$('button[aria-label="Delete"]'));
      assert.deepStrictEqual(WORKER.called(), []);
    });
  });

  it.live('reports why the generation could not be loaded in a failure toast', () => {
    return Effect.gen(function* () {
      WORKER.serve({
        ResultInfo: Exit.fail(GONE),
      });

      const view = yield* renderScoped(
        createElement(Result, {
          address: generationRef('draft', 'missing-result'),
          hydration: [],
        }),
      );

      yield* settled(() => {
        return view.$('[data-tone="failure"]')?.textContent === GONE.message;
      });

      assert.strictEqual(view.$('[data-tone="failure"]')?.textContent, GONE.message);
      assert.isNull(view.$('[aria-roledescription="slide"]'));
    });
  });
});
