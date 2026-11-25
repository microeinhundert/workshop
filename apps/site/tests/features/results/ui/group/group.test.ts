// @vitest-environment happy-dom
import { assert, describe, it } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { click, quiet, renderScoped, settled } from '@studio/test-kit/component-views.ts';
import { Array, Effect, Exit, Option, Predicate, Schema, String, Struct } from 'effect';
import { createElement } from 'remix/component';

import { GroupProgressSchema, GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { Group } from '#src/features/results/ui/group/group.tsx';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';
import { groupStatusQuery } from '#src/shared/rpc/client/studio-queries.ts';
import { TILE_GRID_SIZES } from '#src/shared/ui/grid-sizes.ts';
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

/**
 * The address of a group whose saved state is still followed.
 */
const FOLLOWED = generationRef('draft', 'followed-group');

/**
 * A group the server saved while its members were still being polled, so the page follows its live progress.
 */
const followedGroup = () => {
  return {
    ...finishedGroup(FOLLOWED),
    polling: {
      continuePolling: true,
    },
  };
};

/**
 * How often the page sent an RPC with the given tag.
 */
const callsOf = (tag: string) => {
  return Array.length(
    Array.filter(WORKER.called(), (called) => {
      return called === tag;
    }),
  );
};

describe('Group page', () => {
  it.live('shows the saved group with the way back to the groups', () => {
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
        return Array.contains(WORKER.called(), 'GroupStatus');
      });

      assert.strictEqual(view.$('h1')?.textContent, '1 image');
      assert.strictEqual(view.$('#group-summary')?.textContent, 'Nov 18, 2026 · 1 ready · 2k resolution');
      assert.strictEqual(view.$('#notice')?.textContent, '');
      assert.isNotNull(view.$('#refresh'));
      assertSome(Option.fromNullishOr(view.$('main a')?.getAttribute('href')), '/groups');
      assert.deepStrictEqual(WORKER.called(), ['ResultInfo']);
    });
  });

  it.live('refreshes the saved group from the refresh button right of the delete button in the header', () => {
    return Effect.gen(function* () {
      const address = generationRef('draft', 'refreshed-group');
      const saved = yield* Schema.encodeEffect(GroupStateSchema)(finishedGroup(address));
      WORKER.serve({
        GroupStatus: Exit.succeed(saved),
      });

      const view = yield* renderScoped(
        createElement(Group, {
          address,
          hydration: groupStatusQuery.seed(address, finishedGroup(address)),
        }),
      );

      yield* settled(() => {
        return view.$('header #delete-group + #refresh') !== null;
      });
      yield* click(view, 'header #refresh', () => {
        return callsOf('GroupStatus') === 1;
      });

      assert.strictEqual(callsOf('GroupStatus'), 1);
    });
  });

  it.live('asks for its tiles at a third of the page column', () => {
    return Effect.gen(function* () {
      const address = generationRef('draft', 'column-group');
      const saved = finishedGroup(address);

      const pictured = {
        ...saved,
        items: Array.map(saved.items, (item) => {
          return {
            ...item,
            imageUrl: `/image/${address.draftId}/member`,
          };
        }),
      };

      const view = yield* renderScoped(
        createElement(Group, {
          address,
          hydration: groupStatusQuery.seed(address, pictured),
        }),
      );

      yield* settled(() => {
        return view.$('main [aria-label^="Open"] img') !== null;
      });

      assertSome(Option.fromNullishOr(view.$('main [aria-label^="Open"] img')?.getAttribute('sizes')), TILE_GRID_SIZES.column);
    });
  });

  it.live('reports why the group could not be loaded in a failure toast', () => {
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
        return view.$('[data-tone="failure"]')?.textContent === GONE.message;
      });

      assert.strictEqual(view.$('[data-tone="failure"]')?.textContent, GONE.message);
      assert.isNull(view.$('#group-summary'));
    });
  });

  it.live('refreshes the saved group when a member is starred in the viewer and leaves its live progress running', () => {
    return Effect.gen(function* () {
      const saved = yield* Schema.encodeEffect(GroupStateSchema)(finishedGroup(FOLLOWED));
      const progress = yield* Schema.encodeEffect(GroupProgressSchema)(Struct.omit(followedGroup(), ['promptDetails']));
      WORKER.serve({
        Favorite: Exit.succeed(generationRef('draft', 'member')),
        GroupProgress: [progress],
        GroupStatus: Exit.succeed(saved),
      });

      const view = yield* renderScoped(
        createElement(Group, {
          address: FOLLOWED,
          hydration: groupStatusQuery.seed(FOLLOWED, followedGroup()),
        }),
      );

      yield* settled(() => {
        return callsOf('GroupProgress') === 1 && view.$('main button[aria-label^="Open"]') !== null;
      });

      yield* click(view, 'main button[aria-label^="Open"]', (shown) => {
        return shown.$('dialog#viewer button[aria-pressed]') !== null;
      });
      yield* click(view, 'dialog#viewer button[aria-pressed]', () => {
        return callsOf('GroupStatus') === 1;
      });
      yield* quiet(() => {
        return callsOf('GroupProgress') > 1;
      });

      assert.deepStrictEqual(Array.filter(WORKER.called(), Predicate.not(String.startsWith('ResultInfo'))), ['GroupProgress', 'Favorite', 'GroupStatus']);
    });
  });
});
