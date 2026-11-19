// @vitest-environment happy-dom
import { describe, it } from '@effect/vitest';
import { Array, DateTime, Effect, Exit, Option } from 'effect';
import { createElement } from 'remix/component';
import { render } from 'remix/component/test';
import { expect, vi } from 'vite-plus/test';

import type { GalleryPageSchema } from '@/features/generations/model/gallery-views';
import type { GroupStateSchema } from '@/features/generations/model/group-views';
import { Gallery } from '@/features/generations/ui/gallery';
import { Group } from '@/features/generations/ui/group';
import { NotFoundError } from '@/shared/model/errors';
import { galleryQuery, groupStatusQuery } from '@/shared/rpc/studio-client';

import { stubStudioWorker } from './helpers/studio-worker-stub.ts';

/**
 * The Worker behind the page's Studio RPCs.
 */
const WORKER = stubStudioWorker();

/**
 * The Studio failure the Worker answers a deletion with when the generation is already gone.
 */
const GONE = NotFoundError.make({ message: 'This generation no longer exists.' });

/**
 * The newest gallery page with one saved generation.
 */
const GALLERY_PAGE: typeof GalleryPageSchema.Type = {
  generations: [{ created: DateTime.makeUnsafe('2026-11-18'), draft_id: 'draft', prompt: 'A saved composition', request_id: 'job', resolution: '2k', status: 'Ready' }],
  next_cursor: null,
};

/**
 * The address of the group on the group page.
 */
const GROUP_ADDRESS = { draft_id: 'draft', request_id: 'group' };

/**
 * A finished group of one image, as the server saved it.
 */
const GROUP: typeof GroupStateSchema.Type = {
  ...GROUP_ADDRESS,
  count: 1,
  counts: { active: 0, deleted: 0, failed: 0, queued: 0, ready: 1, unknown: 0 },
  cover_request_id: 'member',
  created: DateTime.makeUnsafe('2026-11-18'),
  items: [{ download_url: '/download/draft/member', draft_id: 'draft', error: null, index: 1, request_id: 'member', status: 'Ready' }],
  kind: 'bulk',
  polling: { continue_polling: false, retry_after_seconds: null },
  prompt: 'A saved composition',
  prompt_details: { source: 'submitted', text: 'A saved composition' },
  resolution: '2k',
  status: 'Ready',
  submission_remaining: false,
  view_url: '/generations/draft/group',
};

/**
 * Clicks an element of the page and lets the programs it starts settle.
 */
const click = Effect.fnUntraced(function* (view: ReturnType<typeof render>, selector: string) {
  yield* Effect.promise(() => {
    return view.act(() => {
      view.$(selector)?.click();
    });
  });
  yield* Effect.sleep('20 millis');
});

/**
 * Renders the newest gallery page as the server seeded it.
 */
const renderGallery = () => {
  return render(createElement(Gallery, { hydration: galleryQuery.seed({}, GALLERY_PAGE), position: {} }));
};

/**
 * Whether the deletion dialog is shown.
 */
const dialogOpen = (view: ReturnType<typeof render>) => {
  return view.$('#delete-dialog')?.hasAttribute('open');
};

describe('Deletion flow', () => {
  it.live('asks to confirm the deletion of the card whose delete button was pressed', () => {
    return Effect.gen(function* () {
      WORKER.serve({});
      const view = renderGallery();
      yield* click(view, 'article button');
      expect([dialogOpen(view), view.$('#delete-title')?.textContent]).toStrictEqual([true, 'Delete this generation?']);
      view.cleanup();
    });
  });

  it.live('closes the dialog once the confirmed deletion succeeds', () => {
    return Effect.gen(function* () {
      WORKER.serve({ DeleteGeneration: Exit.succeed({ deleted: true, draft_id: 'draft', request_id: 'job', status: 'Deleted' }), ListGenerations: Exit.succeed({ generations: [], next_cursor: null }) });
      const view = renderGallery();
      yield* click(view, 'article button');
      yield* click(view, '#confirm');
      expect([dialogOpen(view), Array.head(WORKER.called())]).toStrictEqual([false, Option.some('DeleteGeneration')]);
      view.cleanup();
    });
  });

  it.live('keeps the dialog open with the reason when the deletion fails', () => {
    return Effect.gen(function* () {
      WORKER.serve({ DeleteGeneration: Exit.fail(GONE) });
      const view = renderGallery();
      yield* click(view, 'article button');
      yield* click(view, '#confirm');
      expect([dialogOpen(view), view.$('#delete-error')?.textContent]).toStrictEqual([true, GONE.message]);
      view.cleanup();
    });
  });

  it.live('forgets the failure of an earlier attempt once the dialog is closed', () => {
    return Effect.gen(function* () {
      WORKER.serve({ DeleteGeneration: Exit.fail(GONE) });
      const view = renderGallery();
      yield* click(view, 'article button');
      yield* click(view, '#confirm');
      yield* click(view, '#cancel');
      yield* click(view, 'article button');
      expect([dialogOpen(view), view.$('#delete-error')?.textContent]).toStrictEqual([true, '']);
      view.cleanup();
    });
  });

  it.live('returns to the gallery once the group of the group page is deleted', () => {
    return Effect.gen(function* () {
      WORKER.serve({ DeleteGroup: Exit.succeed({ count: 1, deleted: true, draft_id: 'draft', kind: 'bulk', request_id: 'group', status: 'Deleted', view_url: '/generations' }) });
      const assign = vi.spyOn(globalThis.location, 'assign').mockReturnValue();
      const view = render(createElement(Group, { address: GROUP_ADDRESS, hydration: groupStatusQuery.seed(GROUP_ADDRESS, GROUP) }));
      yield* click(view, '#delete-group');
      yield* click(view, '#confirm');
      expect(assign.mock.calls).toStrictEqual([['/generations']]);
      view.cleanup();
    });
  });
});
