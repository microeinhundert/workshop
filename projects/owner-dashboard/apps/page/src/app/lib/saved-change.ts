import { causeProblem } from '@microeinhundert/effect-kit';
import { DateTime, Effect, Option } from 'effect';

import type { ChangeRefused } from '#src/shared/model/document-store-failures.ts';
import { DocumentStore } from '#src/shared/model/document-store.ts';
import type { OwnerChange } from '#src/shared/model/owner-change.ts';

/**
 * What the page says to a change, where it says anything, and the change that takes it back.
 */
interface ChangeAnswer {
  readonly text: Option.Option<string>;
  readonly undo: Option.Option<OwnerChange>;
}

/**
 * What the page says to a change that is not saved.
 */
const NOT_SAVED: ChangeAnswer = {
  text: Option.some('That was not saved. Try again.'),
  undo: Option.none(),
};

/**
 * Tells of a change that is not saved.
 */
const refusedChange = ({ cause, collection }: ChangeRefused) => {
  return Effect.logWarning('change_refused').pipe(
    Effect.annotateLogs({
      collection,
      problem: causeProblem(cause),
    }),
    Effect.as(NOT_SAVED),
  );
};

/**
 * Saves a change, and answers with what the page says to it.
 */
export const savedChange = Effect.fn('savedChange')(function* ({ answer, collection, fieldsAt, id, undo }: OwnerChange) {
  const documentStore = yield* DocumentStore;
  const now = yield* DateTime.now;

  return yield* documentStore
    .change({
      collection,
      fields: fieldsAt(DateTime.formatIso(now)),
      id,
    })
    .pipe(
      Effect.as<ChangeAnswer>({
        text: answer,
        undo,
      }),
      Effect.catchTag('ChangeRefused', refusedChange),
    );
});
