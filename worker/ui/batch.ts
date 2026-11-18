import { Effect, Ref, Semaphore } from 'effect';
import type { GroupState } from '../shared/view-models.ts';
import { callTool } from './api.ts';
import { createBatchView } from './batch-view.ts';
import { createDeleteDialog } from './delete-dialog.ts';
import { elementById, listen, mountPage } from './lifecycle.ts';

mountPage(
  Effect.gen(function* () {
    const root = elementById('main', 'main');
    const ref = { draft_id: root.dataset.draft, request_id: root.dataset.request };
    const notice = elementById('notice', 'p');
    const refresh = elementById('refresh', 'button');
    const removeGroup = elementById('delete-group', 'button');
    const grid = elementById('group-items', 'div');
    const current = yield* Ref.make<GroupState | null>(null);
    const cursor = yield* Ref.make(0);
    const lock = yield* Semaphore.make(1);
    const scope = yield* Effect.scope;
    const selectForDeletion = yield* createDeleteDialog((item) =>
      item.kind === 'bulk'
        ? Effect.sync(() => {
            location.href = '/generations';
          })
        : load(false),
    );
    const renderItems = createBatchView(grid, (item) => {
      Effect.runFork(Effect.forkIn(selectForDeletion(item), scope));
    });
    const load = (poll: boolean): Effect.Effect<void> =>
      lock.withPermit(
        Effect.gen(function* () {
          yield* Effect.sync(() => {
            refresh.disabled = true;
            grid.setAttribute('aria-busy', 'true');
          });
          yield* Effect.gen(function* () {
            const next = yield* callTool(
              poll ? 'compose_poll_bulk' : 'compose_bulk_status',
              {
                ...ref,
                ...(poll ? { poll_cursor: yield* Ref.get(cursor) } : {}),
              },
            );
            yield* Ref.set(current, next);
            if (next.next_poll_cursor !== undefined)
              yield* Ref.set(cursor, next.next_poll_cursor);
            yield* Effect.sync(() => {
              renderItems(next.items);
              elementById('group-summary', 'p').textContent =
                `${next.count} images · ${next.counts.ready} ready · ${next.resolution} resolution`;
              elementById('group-prompt', 'pre').textContent =
                next.prompt_details.text || 'No prompt available.';
              notice.textContent = next.submission_remaining
                ? `${next.counts.queued} images are queued. Continue your ChatGPT conversation to submit the remaining items.`
                : next.polling.continue_polling
                  ? `${next.counts.ready} of ${next.count} ready. Updating automatically…`
                  : next.counts.unknown
                    ? 'Some submissions need attention. Their outcome is uncertain; do not submit them again.'
                    : next.counts.failed
                      ? `${next.counts.ready} ready · ${next.counts.failed} unsuccessful. No failed items are retried automatically.`
                      : next.counts.deleted === next.count
                        ? 'All images in this group have been deleted.'
                        : 'Your group is ready.';
              if (next.poll_errors?.length)
                notice.textContent =
                  'Some status checks could not complete. Saved images remain available; checking again…';
              removeGroup.disabled = false;
            });
          }).pipe(
            Effect.catchTag('StudioRequestError', (error) =>
              Effect.sync(() => {
                notice.textContent = error.message;
              }),
            ),
            Effect.ensuring(
              Effect.sync(() => {
                refresh.disabled = false;
                grid.setAttribute('aria-busy', 'false');
              }),
            ),
          );
        }),
      );
    yield* listen(refresh, 'click', () => load(true));
    yield* listen(removeGroup, 'click', () =>
      Ref.get(current).pipe(
        Effect.flatMap((value) => (value ? selectForDeletion(value) : Effect.void)),
      ),
    );
    yield* load(false);
    yield* Effect.forkScoped(
      Effect.gen(function* () {
        while (true) {
          yield* Effect.sleep('2500 millis');
          const value = yield* Ref.get(current);
          if (value?.polling.continue_polling) yield* load(true);
        }
      }),
    );
  }),
);
