// @vitest-environment happy-dom
import { assert, describe, it } from '@effect/vitest';
import { click, type ComponentView, quiet, renderScoped } from '@studio/test-kit/component-views.ts';
import { Array, Effect, Exit, HashSet, pipe, Schema, String, Struct } from 'effect';
import { createElement } from 'remix/component';

import { GroupAdditionRequestSchema, GroupSubmissionSchema } from '#src/features/generations/model/group-views.ts';
import { Group } from '#src/features/results/ui/group/group.tsx';
import { groupStatusQuery } from '#src/shared/rpc/client/studio-queries.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { finishedGroup } from '#tests/helpers/page-views.ts';
import { stubStudioWorker } from '#tests/helpers/worker-rpc-stub.ts';

/**
 * The Worker behind the page's Studio RPCs.
 */
const WORKER = stubStudioWorker();

/**
 * The address of the group on the page.
 */
const ADDRESS = generationRef('draft', 'group');

/**
 * The group as the Worker answers an addition that submitted every image it asked for.
 */
const addedGroup = Schema.encodeEffect(GroupSubmissionSchema)({
  ...Struct.omit(finishedGroup(ADDRESS), ['promptDetails']),
  submissionRemaining: false,
});

/**
 * Renders the group page as the server seeded it, for the rest of the test.
 */
const renderGroup = () => {
  return renderScoped(
    createElement(Group, {
      address: ADDRESS,
      hydration: groupStatusQuery.seed(ADDRESS, finishedGroup(ADDRESS)),
    }),
  );
};

/**
 * Whether the confirmation of an addition is shown.
 */
const dialogOpen = (view: ComponentView) => {
  return view.$('#addition-dialog')?.hasAttribute('open') === true;
};

/**
 * Opens the addition dialog and steps its count up from one image to the given count, waiting after each step until
 * its question names the new count.
 */
const chooseCount = Effect.fn('chooseCount')(function* (view: ComponentView, count: number) {
  yield* click(view, '#add-images', dialogOpen);

  const steps = pipe(Array.range(1, count), Array.drop(1));

  yield* Effect.forEach(
    steps,
    (stepped) => {
      return click(view, '#addition-more', (current) => {
        return String.includes(`Add ${stepped} images`)(current.$('#addition-title')?.textContent ?? '');
      });
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * The additions the page sent, decoded.
 */
const sentAdditions = Effect.suspend(() => {
  return Effect.forEach(
    WORKER.payloads('AddToGroup'),
    (payload) => {
      return Schema.decodeUnknownEffect(GroupAdditionRequestSchema)(payload);
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * Whether the page has sent the given number of additions and shows why the last one failed.
 */
const sentAdditionsCount = (count: number) => {
  return (view: ComponentView) => {
    return WORKER.payloads('AddToGroup').length === count && view.$('#addition-error')?.textContent !== '';
  };
};

/**
 * Whether the page has sent an addition to the Worker.
 */
const sentAnAddition = () => {
  return Array.isReadonlyArrayNonEmpty(WORKER.payloads('AddToGroup'));
};

describe('Adding images on the group page', () => {
  it.live('states the number of paid images before submitting any', () => {
    return Effect.gen(function* () {
      WORKER.serve({});
      const view = yield* renderGroup();

      yield* chooseCount(view, 3);
      yield* quiet(sentAnAddition);

      assert.strictEqual(view.$('#addition-title')?.textContent, 'Add 3 images to this group?');
      assert.include(view.$('#addition-description')?.textContent, 'This submits 3 paid BFL images');
      assert.deepStrictEqual(WORKER.payloads('AddToGroup'), []);
    });
  });

  it.live('submits the chosen number of images once the addition is confirmed', () => {
    return Effect.gen(function* () {
      const added = yield* addedGroup;
      WORKER.serve({
        AddToGroup: Exit.succeed(added),
      });
      const view = yield* renderGroup();
      yield* chooseCount(view, 3);

      yield* click(view, '#addition-confirm', (current) => {
        return !dialogOpen(current);
      });

      const additions = yield* sentAdditions;
      assert.deepStrictEqual(
        Array.map(additions, (addition) => {
          return [addition.draftId, addition.requestId, addition.count];
        }),
        [['draft', 'group', 3]],
      );
    });
  });

  it.live('submits nothing when the addition is cancelled', () => {
    return Effect.gen(function* () {
      WORKER.serve({});
      const view = yield* renderGroup();
      yield* chooseCount(view, 2);

      yield* click(view, '#addition-cancel', (current) => {
        return !dialogOpen(current);
      });
      yield* quiet(sentAnAddition);

      assert.isFalse(dialogOpen(view));
      assert.deepStrictEqual(WORKER.payloads('AddToGroup'), []);
    });
  });

  it.live('reuses the request ID of a failed addition when it is confirmed again', () => {
    return Effect.gen(function* () {
      WORKER.serve({});
      const view = yield* renderGroup();
      yield* chooseCount(view, 1);

      yield* click(view, '#addition-confirm', sentAdditionsCount(1));
      yield* click(view, '#addition-confirm', sentAdditionsCount(2));

      const additions = yield* sentAdditions;
      const requestIds = HashSet.fromIterable(Array.map(additions, Struct.get('additionRequestId')));
      assert.deepStrictEqual([additions.length, HashSet.size(requestIds)], [2, 1]);
    });
  });
});
