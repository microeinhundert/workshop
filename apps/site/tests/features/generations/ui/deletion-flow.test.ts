// @vitest-environment happy-dom
import { assert, describe, it } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { click, type ComponentView, renderScoped } from '@studio/test-kit/component-views.ts';
import { recordedCalls } from '@studio/test-kit/scripted-operation.ts';
import { Array, DateTime, Effect, Exit, MutableRef, Option, Predicate } from 'effect';
import { createElement } from 'remix/component';

import type { GalleryPageSchema } from '#src/features/generations/model/gallery-views.ts';
import { Gallery } from '#src/features/generations/ui/gallery.tsx';
import { GroupHeader } from '#src/features/generations/ui/group-header.tsx';
import { Group } from '#src/features/generations/ui/group.tsx';
import { IdentifierSchema } from '#src/shared/model/identifiers.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';
import { galleryQuery, groupStatusQuery } from '#src/shared/rpc/studio-queries.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { stubPageNavigation } from '#tests/helpers/page-navigation-stub.ts';
import { finishedGroup } from '#tests/helpers/page-views.ts';
import { stubStudioWorker } from '#tests/helpers/worker-rpc-stub.ts';

import actions from '#src/features/generations/ui/generation-card-actions/generation-card-actions.module.css';

/**
 * The navigation of the page, which records where the page goes instead of loading it.
 */
const NAVIGATION = stubPageNavigation();

/**
 * The Worker behind the page's Studio RPCs.
 */
const WORKER = stubStudioWorker();

/**
 * The Studio failure the Worker answers a deletion with when the generation is already gone.
 */
const GONE = NotFoundError.make({
  message: 'This generation no longer exists.',
});

/**
 * The newest gallery page with one saved generation.
 */
const GALLERY_PAGE: typeof GalleryPageSchema.Type = {
  generations: [
    {
      created: DateTime.makeUnsafe('2026-11-18'),
      draftId: IdentifierSchema.make('draft'),
      input: {
        prompt: 'A saved composition',
      },
      kind: 'single',
      requestId: IdentifierSchema.make('job'),
      resolution: '2k',
      status: 'Ready',
    },
  ],
  nextCursor: Option.none(),
};

/**
 * The address of the group on the group page.
 */
const GROUP_ADDRESS = generationRef('draft', 'group');

/**
 * The message the dialog shows when the deletion ended without a Studio failure.
 */
const UNEXPECTED = 'Studio ran into an unexpected problem. Reload the page to try again.';

/**
 * Renders the newest gallery page as the server seeded it, for the rest of the test.
 */
const renderGallery = () => {
  return renderScoped(
    createElement(Gallery, {
      hydration: galleryQuery.seed({}, GALLERY_PAGE),
      position: {},
    }),
  );
};

/**
 * Whether the deletion dialog is shown.
 */
const dialogOpen = (view: ComponentView) => {
  return view.$('#delete-dialog')?.hasAttribute('open') === true;
};

/**
 * Whether the deletion dialog is closed.
 */
const dialogClosed = (view: ComponentView) => {
  return !dialogOpen(view);
};

/**
 * The reason the dialog gives for a failed deletion, empty while it reports none.
 */
const failureText = (view: ComponentView) => {
  return view.$('#delete-error')?.textContent ?? '';
};

/**
 * Whether the dialog reports why the deletion failed.
 */
const showsFailure = (view: ComponentView) => {
  return failureText(view) !== '';
};

/**
 * Presses the delete button of the gallery card and waits for the deletion dialog.
 */
const openDialog = (view: ComponentView) => {
  return click(view, `article .${actions.delete}`, dialogOpen);
};

describe('Deletion flow', () => {
  it.live('asks to confirm the deletion of the card whose delete button was pressed', () => {
    return Effect.gen(function* () {
      WORKER.serve({});
      const view = yield* renderGallery();

      yield* openDialog(view);

      assert.isTrue(dialogOpen(view));
      assert.strictEqual(view.$('#delete-title')?.textContent, 'Delete this generation?');
    });
  });

  it.live('closes the dialog once the confirmed deletion succeeds', () => {
    return Effect.gen(function* () {
      WORKER.serve({
        DeleteGeneration: Exit.succeed({
          deleted: true,
          draftId: IdentifierSchema.make('draft'),
          requestId: IdentifierSchema.make('job'),
          status: 'Deleted',
        }),
        ListGenerations: Exit.succeed({
          generations: [],
          nextCursor: Option.none(),
        }),
      });
      const view = yield* renderGallery();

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
      const view = yield* renderGallery();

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
      const view = yield* renderGallery();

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
      const view = yield* renderGallery();

      yield* openDialog(view);
      yield* click(view, '#confirm', showsFailure);
      yield* click(view, '#cancel', dialogClosed);
      yield* openDialog(view);

      assert.isTrue(dialogOpen(view));
      assert.strictEqual(failureText(view), '');
    });
  });

  it.live('returns to the gallery once the group of the group page is deleted', () => {
    return Effect.gen(function* () {
      WORKER.serve({
        DeleteGroup: Exit.succeed({
          count: 1,
          deleted: true,
          draftId: IdentifierSchema.make('draft'),
          kind: 'group',
          requestId: IdentifierSchema.make('group'),
          status: 'Deleted',
          viewUrl: '/generations',
        }),
      });

      const view = yield* renderScoped(
        createElement(Group, {
          address: GROUP_ADDRESS,
          hydration: groupStatusQuery.seed(GROUP_ADDRESS, finishedGroup(GROUP_ADDRESS)),
        }),
      );

      yield* click(view, '#delete-group', dialogOpen);
      yield* click(view, '#confirm', () => {
        return recordedCalls(NAVIGATION).length > 0;
      });

      assert.deepStrictEqual(recordedCalls(NAVIGATION), [['/generations']]);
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
        createElement(GroupHeader, {
          group: finishedGroup(GROUP_ADDRESS),
        }),
      );
      view.root.flush();

      assert.deepStrictEqual(MutableRef.get(failures), ['A deletion request must render inside a DeletionFlow']);
    });
  });
});
