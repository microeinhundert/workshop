import { Console, Effect, Function, Result } from 'effect';

import { LIST_FLAGS, placeFlags } from '#src/app/cli/list-flags.ts';
import { listEditor, type ListFiles, orRefusedList } from '#src/features/version-list/lib/list-editor.ts';
import { requireWithout, type VersionPlace } from '#src/features/version-list/model/list-changes.ts';
import type { Product } from '#src/features/version-list/model/product.ts';
import type { Version } from '#src/features/version-list/model/version.ts';

/**
 * The flags of the command that takes a Version of a product off
 * its list, for a product called by a word such as `Viewer`.
 */
export const removalFlags = (word: string) => {
  return {
    files: LIST_FLAGS,
    place: placeFlags(word),
  };
};

/**
 * What the command is told, by {@link removalFlags}.
 */
interface RemovalInput {
  readonly files: ListFiles;
  readonly place: VersionPlace;
}

/**
 * Makes the handler of the command that takes one Version off the signed list
 * of a file and keeps every other one. An app that has installed it keeps it.
 */
export const removalHandler = <Listed extends Version>(product: Product<Listed>) => {
  const openList = listEditor(product);

  return Effect.fn('removeVersion')(function* ({ files, place }: RemovalInput) {
    const { current, save } = yield* openList(files);

    const { versions } = yield* orRefusedList(files.list, Result.fromOption(current, Function.constant('does not exist')));
    const others = yield* orRefusedList(files.list, requireWithout(versions, place));
    const saved = yield* save(others);

    yield* Console.log(saved);
  });
};
