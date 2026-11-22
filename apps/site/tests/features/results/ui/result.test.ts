// @vitest-environment happy-dom
import { assert, describe, it } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { type ComponentView, quiet, renderScoped, settled } from '@studio/test-kit/component-views.ts';
import { Array, Effect, Exit, Option, String } from 'effect';
import { createElement } from 'remix/component';

import type { LineageLinkSchema } from '#src/features/results/model/result-views.ts';
import { Result } from '#src/features/results/ui/result.tsx';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';
import { resultInfoQuery } from '#src/shared/rpc/studio-queries.ts';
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

/**
 * Each section of the sidebar panel, in order, named by its accessible label, the id of its heading or its tag.
 */
const panelSections = (view: ComponentView) => {
  return Array.map(Array.fromIterable(view.$$('aside > div > *')), (section) => {
    return section.getAttribute('aria-label') ?? section.getAttribute('aria-labelledby') ?? String.toLowerCase(section.tagName);
  });
};

describe('Result page', () => {
  it.live('shows the repeat action, related images, facts and prompt as sections of one panel, with the saving help below it', () => {
    return Effect.gen(function* () {
      WORKER.serve({});

      const address = generationRef('draft', 'repeated-result');

      const lineage: readonly (typeof LineageLinkSchema.Type)[] = [
        {
          relation: 'repeatOf',
          url: '/results/draft/first',
        },
        {
          relation: 'group',
          url: '/groups/draft/group',
        },
      ];

      const info = {
        ...finishedResult(address),
        lineage,
      };

      const view = yield* renderScoped(
        createElement(Result, {
          address,
          hydration: resultInfoQuery.seed(address, info),
        }),
      );

      yield* settled(() => {
        return view.$('aside > div') !== null;
      });

      assert.deepStrictEqual(panelSections(view), ['Repeat this image', 'Related images', 'result-facts-title', 'details']);
      assert.isNotNull(view.$('aside > details'));
    });
  });

  it.live('downloads the original from the URL the server presented', () => {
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
        return view.$('a[download]') !== null;
      });
      yield* quiet(() => {
        return Array.isReadonlyArrayNonEmpty(WORKER.called());
      });

      assertSome(attributeOf(view, 'a[download]', 'href'), info.downloadUrl);
      assertSome(Option.map(Option.fromNullishOr(view.$('a[download]')?.textContent), String.trim), 'Download PNG');
      assertSome(attributeOf(view, 'main a', 'href'), '/generations');
      assert.deepStrictEqual(WORKER.called(), []);
    });
  });

  it.live('reports why the generation could not be loaded inside the page', () => {
    return Effect.gen(function* () {
      WORKER.serve({
        ResultInfo: Exit.fail(GONE),
      });
      const address = generationRef('draft', 'missing-result');

      const view = yield* renderScoped(
        createElement(Result, {
          address,
          hydration: [],
        }),
      );

      yield* settled(() => {
        return view.$('#page-notice')?.textContent === GONE.message;
      });

      assert.strictEqual(view.$('#page-notice')?.textContent, GONE.message);
      assert.isNull(view.$('a[download]'));
      assert.isNotNull(view.$('footer'));
    });
  });
});
