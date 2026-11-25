// @vitest-environment happy-dom
import { assert, describe, it } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { click, type ComponentView, quiet, renderScoped, settled } from '@studio/test-kit/component-views.ts';
import { Array, Effect, Exit, Option, String } from 'effect';
import { createElement } from 'remix/component';

import type { LineageLinkSchema } from '#src/features/results/model/result-views.ts';
import { ResultDetails } from '#src/features/results/ui/result-details/result-details.tsx';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';
import { resultInfoQuery } from '#src/shared/rpc/studio-queries.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { finishedResult } from '#tests/helpers/page-views.ts';
import { stubStudioWorker } from '#tests/helpers/worker-rpc-stub.ts';

/**
 * The Worker behind the details' Studio RPCs.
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
 * The name of one part of the details: its id, its accessible label, the id of its heading or its tag.
 */
const partName = (part: Element) => {
  return Option.firstSomeOf([Option.liftPredicate(part.id, String.isNonEmpty), Option.fromNullishOr(part.getAttribute('aria-label')), Option.fromNullishOr(part.getAttribute('aria-labelledby'))]).pipe(
    Option.getOrElse(() => {
      return String.toLowerCase(part.tagName);
    }),
  );
};

/**
 * The name of every child of an element, in order.
 */
const partsOf = (element: Element | null | undefined) => {
  return Array.map(Array.fromIterable(element?.children ?? []), partName);
};

/**
 * Each part of the details, in order: the head, the actions and the sections below them.
 */
const detailParts = (view: ComponentView) => {
  return partsOf(view.$('#download')?.parentElement?.parentElement);
};

/**
 * Each action of the details, side by side.
 */
const actionParts = (view: ComponentView) => {
  return partsOf(view.$('#download')?.parentElement);
};

describe('Image details', () => {
  it.live('shows the head, download and repeat side by side, then facts, related images, the prompt and saving help', () => {
    return Effect.gen(function* () {
      WORKER.serve({});
      const address = generationRef('draft', 'repeated-result');

      const lineage: readonly (typeof LineageLinkSchema.Type)[] = [
        {
          relation: 'repeatOf',
          url: '/results/draft/first',
        },
      ];

      const view = yield* renderScoped(
        createElement(ResultDetails, {
          address,
          hydration: resultInfoQuery.seed(address, {
            ...finishedResult(address),
            lineage,
          }),
        }),
      );

      yield* settled(() => {
        return view.$('#download') !== null;
      });

      assert.deepStrictEqual(detailParts(view), ['header', 'div', 'result-facts-title', 'Related images', 'prompt-title', 'details']);
      assert.deepStrictEqual(actionParts(view), ['download', 'Repeat this image']);
    });
  });

  it.live('downloads the original from the URL the server presented without calling the Worker', () => {
    return Effect.gen(function* () {
      WORKER.serve({});
      const address = generationRef('draft', 'saved-result');
      const info = finishedResult(address);

      const view = yield* renderScoped(
        createElement(ResultDetails, {
          address,
          hydration: resultInfoQuery.seed(address, info),
        }),
      );

      yield* settled(() => {
        return view.$('#download') !== null;
      });
      yield* quiet(() => {
        return Array.isReadonlyArrayNonEmpty(WORKER.called());
      });

      assertSome(attributeOf(view, '#download', 'href'), info.downloadUrl);
      assertSome(Option.map(Option.fromNullishOr(view.$('#download')?.textContent), String.trim), 'Download PNG');
      assert.deepStrictEqual(WORKER.called(), []);
    });
  });

  it.live('loads details it was not seeded with and reports why they could not load', () => {
    return Effect.gen(function* () {
      WORKER.serve({
        ResultInfo: Exit.fail(GONE),
      });

      const view = yield* renderScoped(
        createElement(ResultDetails, {
          address: generationRef('draft', 'missing-result'),
          hydration: [],
        }),
      );

      yield* settled(() => {
        return view.$('output')?.textContent === GONE.message;
      });

      assert.strictEqual(view.$('output')?.textContent, GONE.message);
      assert.isNull(view.$('#download'));
    });
  });

  it.live('shows a skeleton of the details while they load', () => {
    return Effect.gen(function* () {
      WORKER.serve({});

      const view = yield* renderScoped(
        createElement(ResultDetails, {
          address: generationRef('draft', 'loading-result'),
          hydration: [],
        }),
      );

      assert.strictEqual(view.$('[aria-busy="true"] output')?.textContent, 'Loading…');
      assert.strictEqual(view.$('h2')?.textContent, 'Details');
    });
  });

  it.live('loads the details again when trying again after they could not load', () => {
    return Effect.gen(function* () {
      const address = generationRef('draft', 'flaky-result');
      WORKER.serve({
        ResultInfo: Exit.fail(GONE),
      });

      const view = yield* renderScoped(
        createElement(ResultDetails, {
          address,
          hydration: [],
        }),
      );

      yield* settled(() => {
        return view.$('#details-retry') !== null;
      });
      WORKER.serve({
        ResultInfo: Exit.succeed(finishedResult(address)),
      });
      yield* click(view, '#details-retry', (current) => {
        return current.$('#download') !== null;
      });

      assert.isNull(view.$('#details-retry'));
    });
  });
});
