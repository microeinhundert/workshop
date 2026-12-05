import { programName } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Option, pipe, String } from 'effect';

import { operandsOf } from '#src/features/protection/model/operand-words.ts';

/**
 * The programs that write the files they are given: the ones that copy or move onto their last operand.
 */
export const COPYING_PROGRAMS = ['cp', 'install', 'ln', 'rsync'];

/**
 * The folder a copy names with `-t <folder>` or `--target-directory=<folder>`.
 */
const targetFolder = (args: readonly string[]) => {
  const flagged = pipe(
    Array.findFirstIndex(args, (arg) => {
      return arg === '-t';
    }),
    Option.flatMap((index) => {
      return Array.get(args, index + 1);
    }),
  );

  return Option.orElse(flagged, () => {
    return Option.map(Array.findFirst(args, String.startsWith('--target-directory=')), String.slice('--target-directory='.length));
  });
};

/**
 * The destination of a copy or move, which may be a folder, and its sources.
 */
const copyDestination = (args: readonly string[]) => {
  const operands = operandsOf(args);

  return Option.match(targetFolder(args), {
    onNone: () => {
      return {
        folder: Array.last(operands),
        sources: Array.dropRight(operands, 1),
      };
    },
    onSome: (folder) => {
      return {
        folder: Option.some(folder),
        sources: Array.filter(operands, (operand) => {
          return operand !== folder;
        }),
      };
    },
  });
};

/**
 * The files a copy or move writes: its destination, and the destination's entry of each source's name, since the
 * destination may be a folder.
 */
export const copyTargets = (args: readonly string[]) => {
  const destination = copyDestination(args);

  return Array.flatMap(Option.toArray(destination.folder), (folder) => {
    return [
      folder,
      ...Array.map(destination.sources, (source) => {
        return `${folder}/${programName(source)}`;
      }),
    ];
  });
};

/**
 * A file a copy, move or link puts a source into, as written: the source and where it may land.
 */
export interface NamedCopy {
  readonly source: string;
  readonly target: string;
}

/**
 * The sources a command copies, moves or links, each with the files it may land on (the destination, and the
 * destination's entry of the source's name).
 */
export const copiedFiles = (program: string, args: readonly string[]): readonly NamedCopy[] => {
  const name = programName(program);

  if (!Array.contains(['mv', ...COPYING_PROGRAMS], name)) {
    return [];
  }

  const destination = copyDestination(args);

  return Array.flatMap(Option.toArray(destination.folder), (folder) => {
    return Array.flatMap(destination.sources, (source) => {
      return [
        {
          source,
          target: folder,
        },
        {
          source,
          target: `${folder}/${programName(source)}`,
        },
      ];
    });
  });
};
