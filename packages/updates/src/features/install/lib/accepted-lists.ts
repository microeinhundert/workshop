import { Effect, Number, Ref } from 'effect';

import { keepAcceptedSequence, readAcceptedSequence } from '#src/features/install/api/accepted-sequence.ts';
import { listReader } from '#src/features/install/api/listed-versions.ts';
import { refusedList } from '#src/features/version-list/lib/list-verifier.ts';
import type { Product } from '#src/features/version-list/model/product.ts';
import type { VersionList } from '#src/features/version-list/model/version-list.ts';
import type { VersionSource } from '#src/features/version-list/model/version-source.ts';
import type { Version } from '#src/features/version-list/model/version.ts';

/**
 * Accepts the number of a list, or refuses the list where its number is lower than the highest that was accepted, now
 * or in an earlier run of the app. The number is on the disk before anything of the list is used: a crash in between
 * leaves a number whose list is accepted once more. The reference has it too, for a disk that keeps nothing.
 */
const acceptSequence = Effect.fnUntraced(function* (highest: Ref.Ref<number>, sequence: number) {
  const kept = yield* readAcceptedSequence();
  const known = yield* Ref.get(highest);

  if (sequence < Number.max(kept, known)) {
    return yield* refusedList('The list is older than one that was accepted before.');
  }

  if (sequence > kept) {
    yield* keepAcceptedSequence(sequence);
  }

  yield* Ref.set(highest, sequence);
});

/**
 * The Versions of a list that has arrived and is trusted, once its number is accepted. It is told the highest number
 * accepted since the app was opened.
 */
export const acceptedVersions = Effect.fnUntraced(function* <Listed extends Version>(highest: Ref.Ref<number>, { sequence, versions }: VersionList<Listed>) {
  yield* acceptSequence(highest, sequence);

  return versions;
});

/**
 * Makes what asks a source for the Versions of a product, in a list that is trusted and no older than any accepted
 * before. It is told the highest number accepted since the app was opened, and one attempt runs at a time. Make it
 * once.
 */
export const listAccepter = <Listed extends Version>(product: Product<Listed>) => {
  const readList = listReader(product);

  return Effect.fn('acceptList')(function* (highest: Ref.Ref<number>, source: VersionSource) {
    const list = yield* Effect.scoped(readList(source));

    return yield* acceptedVersions(highest, list);
  });
};
