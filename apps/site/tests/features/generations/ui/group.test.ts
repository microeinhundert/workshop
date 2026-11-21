// @vitest-environment happy-dom
import { assert, describe, it } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { quiet, renderScoped, settled } from '@studio/test-kit/component-views.ts';
import { Array, Effect, Exit, Option } from 'effect';
import { createElement } from 'remix/component';

import { Group } from '#src/features/generations/ui/group.tsx';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';
import { groupStatusQuery } from '#src/shared/rpc/studio-queries.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { finishedGroup } from '#tests/helpers/page-views.ts';
import { stubStudioWorker } from '#tests/helpers/worker-rpc-stub.ts';

/**
 * The Worker behind the page's Studio RPCs.
 */
const WORKER = stubStudioWorker();

/**
 * The Studio failure the Worker answers with when the group no longer exists.
 */
const GONE = NotFoundError.make({
  message: 'This group no longer exists.',
});

describe('Group page', () => {
  it.live('shows the saved group with the way back to the generations', () => {
    return Effect.gen(function* () {
      WORKER.serve({});
      const address = generationRef('draft', 'saved-group');

      const view = yield* renderScoped(
        createElement(Group, {
          address,
          hydration: groupStatusQuery.seed(address, finishedGroup(address)),
        }),
      );

      yield* settled(() => {
        return view.$('#group-summary') !== null;
      });
      yield* quiet(() => {
        return Array.isReadonlyArrayNonEmpty(WORKER.called());
      });

      assert.strictEqual(view.$('#group-summary')?.textContent, '1 image · 1 ready · 2k resolution');
      assert.strictEqual(view.$('#notice')?.textContent, 'Your group is ready.');
      assertSome(Option.fromNullishOr(view.$('main a')?.getAttribute('href')), '/generations');
      assert.deepStrictEqual(WORKER.called(), []);
    });
  });

  it.live('reports why the group could not be loaded inside the page', () => {
    return Effect.gen(function* () {
      WORKER.serve({
        GroupStatus: Exit.fail(GONE),
      });
      const address = generationRef('draft', 'missing-group');

      const view = yield* renderScoped(
        createElement(Group, {
          address,
          hydration: [],
        }),
      );

      yield* settled(() => {
        return view.$('#page-notice')?.textContent === GONE.message;
      });

      assert.strictEqual(view.$('#page-notice')?.textContent, GONE.message);
      assert.isNull(view.$('#group-summary'));
      assert.isNotNull(view.$('footer'));
    });
  });
});
