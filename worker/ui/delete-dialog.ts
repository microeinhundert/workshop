import { Effect, Ref } from 'effect';
import { callTool } from './api.ts';
import { listen, elementById } from './lifecycle.ts';
export interface DeletionTarget {
  draft_id: string;
  request_id: string;
  kind?: string;
  count?: number;
}
/** Event listeners and in-flight deletions are owned by the page scope. */
export const createDeleteDialog = Effect.fn('Browser.deleteDialog')(function* (
  onDeleted: (item: DeletionTarget) => Effect.Effect<void, never>,
) {
  const dialog = elementById('delete-dialog', 'dialog'),
    confirm = elementById('confirm', 'button'),
    cancel = elementById('cancel', 'button'),
    error = elementById('delete-error', 'p');
  const selected = yield* Ref.make<DeletionTarget | null>(null),
    busy = yield* Ref.make(false);
  yield* listen(cancel, 'click', () => Effect.sync(() => dialog.close()));
  yield* listen(dialog, 'cancel', (event) =>
    Ref.get(busy).pipe(
      Effect.andThen((value) =>
        Effect.sync(() => {
          if (value) event.preventDefault();
        }),
      ),
    ),
  );
  yield* listen(confirm, 'click', () =>
    Effect.gen(function* () {
      if (yield* Ref.getAndSet(busy, true)) return;
      const item = yield* Ref.get(selected);
      if (!item) {
        yield* Ref.set(busy, false);
        return;
      }
      yield* Effect.sync(() => {
        confirm.disabled = cancel.disabled = true;
        error.textContent = '';
      });
      yield* Effect.gen(function* () {
        yield* callTool(
          item.kind === 'bulk' ? 'compose_delete_bulk' : 'compose_delete_generation',
          { draft_id: item.draft_id, request_id: item.request_id },
        );
        yield* Effect.sync(() => dialog.close());
        yield* onDeleted(item);
        yield* Ref.set(selected, null);
      }).pipe(
        Effect.catchTag('StudioRequestError', (failure) =>
          Effect.sync(() => {
            error.textContent = failure.message;
          }),
        ),
        Effect.ensuring(
          Ref.set(busy, false).pipe(
            Effect.andThen(
              Effect.sync(() => {
                confirm.disabled = cancel.disabled = false;
              }),
            ),
          ),
        ),
      );
    }),
  );
  return (item: DeletionTarget) =>
    Ref.set(selected, item).pipe(
      Effect.andThen(
        Effect.sync(() => {
          const group = item.kind === 'bulk';
          elementById('delete-title', 'h2').textContent = group
            ? `Delete this ${item.count}-image group?`
            : 'Delete this generation?';
          elementById('delete-description', 'p').textContent = group
            ? 'This permanently removes every saved image in this group and prevents queued items from being submitted. Drafts and references stay. Running BFL jobs are not cancelled or refunded.'
            : 'This permanently removes its saved image and history entry. Drafts and reference photos stay. This does not cancel a BFL job or refund its charge.';
          confirm.textContent = group ? 'Delete group' : 'Delete generation';
          cancel.textContent = group ? 'Keep group' : 'Keep generation';
          error.textContent = '';
          dialog.showModal();
          cancel.focus();
        }),
      ),
    );
});
