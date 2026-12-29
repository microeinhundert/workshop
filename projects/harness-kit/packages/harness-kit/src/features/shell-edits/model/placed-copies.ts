import { Array, Function, Option, type Path } from 'effect';

import type { LineCopy, LineFiles } from '#src/features/shell-edits/model/line-programs.ts';
import { liesWithin } from '#src/shared/model/path-containment.ts';

/**
 * The files a call changed, and how paths read.
 */
interface ChangedFiles {
  readonly changed: readonly string[];
  readonly path: Path.Path;
}

/**
 * A file a line wrote and one thing a copy of the line takes, each
 * by its absolute path, none where the line does not tell it.
 */
interface TakenFile {
  readonly file: Option.Option<string>;
  readonly source: Option.Option<string>;
}

/**
 * Whether what a copy takes may be the written file or a folder that holds it.
 */
const mayTake = (path: Path.Path, { file, source }: TakenFile) => {
  return Option.match(Option.all([file, source]), {
    onNone: Function.constTrue,
    onSome: ([written, taken]) => {
      return liesWithin(path, written, taken);
    },
  });
};

/**
 * Whether the written file may land on a changed one at the given target. Where
 * the line tells the file and what is taken, it lands at the target or, where that
 * is a folder, under the name of what is taken; otherwise anywhere in the target.
 */
const mayLandAt = (target: string, { file, source }: TakenFile, { changed, path }: ChangedFiles) => {
  return Option.match(Option.all([file, source]), {
    onNone: () => {
      return Array.some(changed, (place) => {
        return liesWithin(path, place, target);
      });
    },
    onSome: ([written, taken]) => {
      const rest = path.relative(taken, written);
      const landings = [path.join(target, rest), path.join(target, path.basename(taken), rest)];

      return Array.isReadonlyArrayNonEmpty(Array.intersection(changed, landings));
    },
  });
};

/**
 * Whether one of the files a line wrote may be what the given copy put in the place of a changed file (`sed … a.ts >
 * tmp && mv tmp a.ts`): a path the line does not tell may be any.
 */
export const placesOneOf = (files: LineFiles, { sources, target }: LineCopy, call: ChangedFiles) => {
  return Array.some(files, (file) => {
    return Array.some(sources, (source) => {
      const taken: TakenFile = {
        file,
        source,
      };

      if (!mayTake(call.path, taken)) {
        return false;
      }

      return Option.match(target, {
        onNone: Function.constTrue,
        onSome: (told) => {
          return mayLandAt(told, taken, call);
        },
      });
    });
  });
};
