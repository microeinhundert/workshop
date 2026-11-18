import { Effect, Ref } from 'effect';
import { createDeleteDialog } from './delete-dialog.ts';
import { GalleryState } from './gallery-state.ts';
import { renderGalleryCards } from './gallery-view.ts';
import { callTool } from './api.ts';
import { listen, mountPage, elementById } from './lifecycle.ts';
mountPage(
  Effect.gen(function* () {
    const grid = elementById('grid', 'div'),
      notice = elementById('notice', 'p'),
      more = elementById('more', 'button'),
      retry = elementById('retry', 'button'),
      empty = elementById('empty-state', 'section');
    const gallery = yield* Ref.make(new GalleryState()),
      busy = yield* Ref.make(false),
      scope = yield* Effect.scope;
    const render = Effect.gen(function* () {
      const value = yield* Ref.get(gallery);
      yield* Effect.sync(() => {
        renderGalleryCards(grid, value.entries, (item) => {
          Effect.runFork(Effect.forkIn(selectForDeletion(item), scope));
        });
        notice.textContent = value.notice;
        empty.hidden = value.size > 0 || !!value.cursor;
        more.hidden = !value.cursor;
      });
    });
    const selectForDeletion = yield* createDeleteDialog((item) =>
      Ref.update(gallery, (value) => value.remove(item)).pipe(
        Effect.andThen(render),
        Effect.andThen(
          Effect.sync(() => {
            notice.textContent =
              item.kind === 'bulk'
                ? 'Generation group deleted.'
                : 'Generation deleted.';
            notice.tabIndex = -1;
            notice.focus();
          }),
        ),
      ),
    );
    const load = Effect.gen(function* () {
      if (yield* Ref.getAndSet(busy, true)) return;
      yield* Effect.sync(() => {
        grid.setAttribute('aria-busy', 'true');
        more.disabled = true;
        retry.hidden = true;
      });
      yield* Effect.gen(function* () {
        const value = yield* Ref.get(gallery),
          page = yield* callTool(
            'compose_generations',
            value.cursor ? { cursor: value.cursor } : {},
          );
        yield* Ref.update(gallery, (current) => current.append(page));
        yield* render;
      }).pipe(
        Effect.catchTag('StudioRequestError', (error) =>
          Effect.sync(() => {
            notice.textContent = error.message;
            retry.hidden = false;
          }),
        ),
        Effect.ensuring(
          Ref.set(busy, false).pipe(
            Effect.andThen(
              Effect.sync(() => {
                grid.setAttribute('aria-busy', 'false');
                more.disabled = false;
              }),
            ),
          ),
        ),
      );
    });
    yield* listen(more, 'click', () => load);
    yield* listen(retry, 'click', () => load);
    yield* load;
  }),
);
