import { programName } from '@studio/shell-syntax';
import { Array, Option, pipe, Predicate, Result, String } from 'effect';

import { launchedCommand } from '#src/shared/model/package-launchers.ts';

/**
 * The programs that write the files they are given: `tee` and the ones that copy or move onto their last operand.
 */
const COPYING_PROGRAMS = ['cp', 'install', 'ln', 'rsync'];

/**
 * The programs that remove, empty or overwrite the files they are given.
 */
const REMOVING_PROGRAMS = ['rm', 'rmdir', 'shred', 'truncate', 'unlink'];

/**
 * The stream editors whose `-i` edits their files in place.
 */
const STREAM_EDITORS = ['gsed', 'sed'];

/**
 * The interpreters whose `-i` (alone or in a cluster such as `-pi`) edits their files in place.
 */
const IN_PLACE_INTERPRETERS = ['perl', 'ruby'];

/**
 * An option of a stream editor that edits in place: `-i`, `-i.bak`, a cluster holding `i` (`-ni`), `--in-place`.
 */
const STREAM_EDITOR_IN_PLACE = /^(?:-[A-Za-z]*i|--in-place)/u;

/**
 * An option cluster of an interpreter that edits in place: `-i`, `-pi`, `-i.bak`.
 */
const INTERPRETER_IN_PLACE = /^-[a-hj-zA-Z]*i/u;

/**
 * A file a command names to write, as written, with the form that writes it and whether it is removed or moved away.
 */
export interface NamedWrite {
  readonly file: string;
  readonly form: string;
  readonly removal: boolean;
}

/**
 * The operands of a command: its arguments that are no options, every one after `--`.
 */
const operandsOf = (args: readonly string[]) => {
  const end = Array.findFirstIndex(args, (arg) => {
    return arg === '--';
  });

  return Option.match(end, {
    onNone: () => {
      return Array.filter(args, Predicate.not(String.startsWith('-')));
    },
    onSome: (index) => {
      return [...Array.filter(Array.take(args, index), Predicate.not(String.startsWith('-'))), ...Array.drop(args, index + 1)];
    },
  });
};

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
 * The files a copy or move writes: its destination, and the destination's entry of each source's name, since the
 * destination may be a folder.
 */
const copyTargets = (args: readonly string[]) => {
  const operands = operandsOf(args);

  const destination = Option.match(targetFolder(args), {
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
 * The files `dd` writes: its `of=`.
 */
const ddTargets = (args: readonly string[]) => {
  return Array.filterMap(args, (arg) => {
    if (!pipe(arg, String.startsWith('of='))) {
      return Result.failVoid;
    }

    return Result.succeed(pipe(arg, String.slice('of='.length)));
  });
};

/**
 * The operands of a command that edits files in place when one of its arguments is an in-place option.
 */
const inPlaceOperands = (args: readonly string[], inPlaceOption: RegExp) => {
  const inPlace = Array.some(args, (arg) => {
    return inPlaceOption.test(arg);
  });

  if (!inPlace) {
    return Array.empty<string>();
  }

  return operandsOf(args);
};

/**
 * The files a program writes from its arguments, and whether it removes or moves them away; one entry per kind of
 * program.
 */
const WRITING_PROGRAMS: readonly {
  readonly programs: readonly string[];
  readonly removal: boolean;
  readonly targets: (args: readonly string[]) => readonly string[];
}[] = [
  {
    programs: ['tee'],
    removal: false,
    targets: operandsOf,
  },
  {
    programs: ['dd'],
    removal: false,
    targets: ddTargets,
  },
  {
    programs: ['mv', ...COPYING_PROGRAMS],
    removal: false,
    targets: copyTargets,
  },
  {
    programs: ['mv'],
    removal: true,
    targets: (args) => {
      return Array.dropRight(operandsOf(args), 1);
    },
  },
  {
    programs: REMOVING_PROGRAMS,
    removal: true,
    targets: operandsOf,
  },
  {
    programs: STREAM_EDITORS,
    removal: false,
    targets: (args) => {
      return inPlaceOperands(args, STREAM_EDITOR_IN_PLACE);
    },
  },
  {
    programs: IN_PLACE_INTERPRETERS,
    removal: false,
    targets: (args) => {
      return inPlaceOperands(args, INTERPRETER_IN_PLACE);
    },
  },
];

/**
 * The files a command, as its program and arguments, would write, each with the form that writes it and whether it is
 * removed or moved away; behind a package launcher (`npx`, `pnpm exec`, `bunx`, …), those of the command it runs.
 */
export const argvTargets = (program: string, args: readonly string[]): readonly NamedWrite[] => {
  const name = programName(program);
  const launched = launchedCommand([name, ...args]);

  if (Option.isSome(launched)) {
    return argvTargets(Array.headNonEmpty(launched.value), Array.drop(launched.value, 1));
  }

  return Array.flatMap(WRITING_PROGRAMS, ({ programs, removal, targets }) => {
    if (!Array.contains(programs, name)) {
      return [];
    }

    return Array.map(targets(args), (file): NamedWrite => {
      return {
        file,
        form: name,
        removal,
      };
    });
  });
};
