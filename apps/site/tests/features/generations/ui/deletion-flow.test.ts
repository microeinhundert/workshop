// @vitest-environment happy-dom
import { assert, describe, it } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { click, type ComponentView, renderScoped } from '@studio/test-kit/component-views.ts';
import { forgetCalls, recordedCalls } from '@studio/test-kit/scripted-operation.ts';
import { Array, Effect, Exit, MutableRef, Option, Predicate } from 'effect';
import { createElement } from 'remix/component';

import { GenerationDeletionSchema } from '#src/features/generations/model/generation-views.ts';
import { cardImage } from '#src/features/results/model/viewer-image.ts';
import { Group } from '#src/features/results/ui/group/group.tsx';
import { Library } from '#src/features/results/ui/library/library.tsx';
import { Result } from '#src/features/results/ui/result.tsx';
import { ViewerActions } from '#src/features/results/ui/viewer-actions/viewer-actions.remix.tsx';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';
import { groupStatusQuery, imagesQuery, resultInfoQuery } from '#src/shared/rpc/client/studio-queries.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';
import { stubPageNavigation } from '#tests/helpers/page-navigation-stub.ts';
import { finishedGroup, finishedResult } from '#tests/helpers/page-views.ts';
import { stubStudioWorker } from '#tests/helpers/worker-rpc-stub.ts';

/**
 * The page navigation the deletion flow leaves a page through.
 */
const NAVIGATION = stubPageNavigation();

/**
 * The Worker behind the deletion's Studio RPCs.
 */
const WORKER = stubStudioWorker();

/**
 * The Studio failure the Worker answers with when the generation no longer exists.
 */
const GONE = NotFoundError.make({
  message: 'This generation no longer exists.',
});

/**
 * The saved image the library shows.
 */
const IMAGE = imageCard('job', {
  prompt: 'A saved composition',
});

/**
 * The address of the group the group page shows.
 */
const GROUP_ADDRESS = generationRef('draft', 'group');

/**
 * The message shown for a defect.
 */
const UNEXPECTED = 'Studio ran into an unexpected problem. Reload the page to try again.';

/**
 * The confirmed deletion of the library's image.
 */
const DELETED = Exit.succeed(
  GenerationDeletionSchema.make({
    deleted: true,
    draftId: DraftIdSchema.make('draft'),
    requestId: RequestIdSchema.make('job'),
    status: 'Deleted',
  }),
);

/**
 * Renders the library with its one image.
 */
const renderLibrary = () => {
  return renderScoped(
    createElement(Library, {
      hydration: imagesQuery.seed(
        {},
        {
          generations: [IMAGE],
          nextCursor: Option.none(),
        },
      ),
      query: {},
    }),
  );
};

/**
 * Whether the delete dialog is open.
 */
const dialogOpen = (view: ComponentView) => {
  return view.$('#delete-dialog')?.hasAttribute('open') === true;
};

/**
 * Whether the delete dialog is closed.
 */
const dialogClosed = (view: ComponentView) => {
  return !dialogOpen(view);
};

/**
 * The failure the delete dialog reports.
 */
const failureText = (view: ComponentView) => {
  return view.$('#delete-error')?.textContent ?? '';
};

/**
 * Whether the delete dialog reports a failure.
 */
const showsFailure = (view: ComponentView) => {
  return failureText(view) !== '';
};

/**
 * Whether the page navigated somewhere.
 */
const navigated = () => {
  return recordedCalls(NAVIGATION).length > 0;
};

/**
 * Opens the viewer at the library's image and presses its delete button.
 */
const openDialog = Effect.fnUntraced(function* (view: ComponentView) {
  yield* click(view, 'a[href="/results/draft/job"]', (shown) => {
    return shown.$('dialog#viewer[open]') !== null;
  });
  yield* click(view, 'dialog#viewer button[aria-label="Delete"]', dialogOpen);
});

describe('Deletion flow', () => {
  it.live('asks to confirm the deletion of the image whose delete button was pressed', () => {
    return Effect.gen(function* () {
      WORKER.serve({});
      const view = yield* renderLibrary();

      yield* openDialog(view);

      assert.isTrue(dialogOpen(view));
      assert.strictEqual(view.$('#delete-title')?.textContent, 'Delete this image?');
    });
  });

  it.live('closes the dialog once the confirmed deletion succeeds', () => {
    return Effect.gen(function* () {
      WORKER.serve({
        DeleteGeneration: DELETED,
        ListImages: Exit.succeed({
          generations: [],
          nextCursor: Option.none(),
        }),
      });
      const view = yield* renderLibrary();

      yield* openDialog(view);
      yield* click(view, '#confirm', dialogClosed);

      assert.isFalse(dialogOpen(view));
      assertSome(Array.head(WORKER.called()), 'DeleteGeneration');
    });
  });

  it.live('keeps the dialog open with the reason when the deletion fails', () => {
    return Effect.gen(function* () {
      WORKER.serve({
        DeleteGeneration: Exit.fail(GONE),
      });
      const view = yield* renderLibrary();

      yield* openDialog(view);
      yield* click(view, '#confirm', showsFailure);

      assert.isTrue(dialogOpen(view));
      assert.strictEqual(failureText(view), GONE.message);
    });
  });

  it.live('lets the dialog close after the deletion hit a defect', () => {
    return Effect.gen(function* () {
      WORKER.serve({
        DeleteGeneration: Exit.die('The Worker broke.'),
      });
      const view = yield* renderLibrary();

      yield* openDialog(view);
      yield* click(view, '#confirm', showsFailure);
      const failure = failureText(view);
      yield* click(view, '#cancel', dialogClosed);

      assert.strictEqual(failure, UNEXPECTED);
      assert.isFalse(dialogOpen(view));
    });
  });

  it.live('forgets the failure of an earlier attempt once the dialog is closed', () => {
    return Effect.gen(function* () {
      WORKER.serve({
        DeleteGeneration: Exit.fail(GONE),
      });
      const view = yield* renderLibrary();

      yield* openDialog(view);
      yield* click(view, '#confirm', showsFailure);
      yield* click(view, '#cancel', dialogClosed);
      yield* click(view, 'dialog#viewer button[aria-label="Delete"]', dialogOpen);

      assert.isTrue(dialogOpen(view));
      assert.strictEqual(failureText(view), '');
    });
  });

  it.live('returns to the library once the image of the image page is deleted', () => {
    return Effect.gen(function* () {
      forgetCalls(NAVIGATION);
      WORKER.serve({
        DeleteGeneration: DELETED,
      });
      const address = generationRef('draft', 'job');

      const view = yield* renderScoped(
        createElement(Result, {
          address,
          hydration: resultInfoQuery.seed(address, finishedResult(address)),
        }),
      );

      yield* click(view, 'button[aria-label="Delete"]', dialogOpen);
      yield* click(view, '#confirm', navigated);

      assert.deepStrictEqual(recordedCalls(NAVIGATION), [['/library']]);
    });
  });

  it.live('returns to the groups once the group of the group page is deleted', () => {
    return Effect.gen(function* () {
      forgetCalls(NAVIGATION);
      WORKER.serve({
        DeleteGroup: Exit.succeed({
          count: 1,
          deleted: true,
          draftId: DraftIdSchema.make('draft'),
          kind: 'group',
          requestId: RequestIdSchema.make('group'),
          status: 'Deleted',
          viewUrl: '/library',
        }),
      });

      const view = yield* renderScoped(
        createElement(Group, {
          address: GROUP_ADDRESS,
          hydration: groupStatusQuery.seed(GROUP_ADDRESS, finishedGroup(GROUP_ADDRESS)),
        }),
      );

      yield* click(view, '#delete-group', dialogOpen);
      yield* click(view, '#confirm', navigated);

      assert.deepStrictEqual(recordedCalls(NAVIGATION), [['/groups']]);
    });
  });

  it.effect('fails the render of a deletion action placed outside a deletion flow', () => {
    return Effect.gen(function* () {
      const failures = MutableRef.make<readonly string[]>([]);
      const view = yield* renderScoped(null);
      view.root.addEventListener('error', (event) => {
        MutableRef.update(failures, Array.append(Predicate.isError(event.error) ? event.error.message : 'not an error'));
      });

      view.root.render(
        createElement(ViewerActions, {
          image: cardImage(IMAGE),
        }),
      );
      view.root.flush();

      assert.deepStrictEqual(MutableRef.get(failures), ['A deletion request must render inside a DeletionFlow']);
    });
  });

  it.live('returns to the groups once the last image of the group page is deleted with its group', () => {
    return Effect.gen(function* () {
      forgetCalls(NAVIGATION);
      WORKER.serve({
        DeleteGeneration: Exit.succeed({
          deleted: true,
          draftId: DraftIdSchema.make('draft'),
          emptiedGroup: GROUP_ADDRESS,
          requestId: RequestIdSchema.make('member'),
          status: 'Deleted',
        }),
      });

      const view = yield* renderScoped(
        createElement(Group, {
          address: GROUP_ADDRESS,
          hydration: groupStatusQuery.seed(GROUP_ADDRESS, finishedGroup(GROUP_ADDRESS)),
        }),
      );

      yield* click(view, 'main button[aria-label^="Open"]', (shown) => {
        return shown.$('dialog#viewer[open]') !== null;
      });
      yield* click(view, 'dialog#viewer button[aria-label="Delete"]', dialogOpen);
      yield* click(view, '#confirm', navigated);

      assert.deepStrictEqual(recordedCalls(NAVIGATION), [['/groups']]);
    });
  });
});
