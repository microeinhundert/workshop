import { programName } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Option, pipe, Predicate, Result, String } from 'effect';

import { launchedCommand } from '#src/shared/model/package-launchers.ts';

/**
 * The programs that write the files they are given: `tee` and the ones that copy or move onto their last operand.
 */
const COPYING_PROGRAMS = ['cp', 'install', 'ln', 'rsync'];

/**
 * The programs that remove or overwrite the files they are given.
 */
const REMOVING_PROGRAMS = ['rm', 'rmdir', 'shred', 'unlink'];

/**
 * The programs that change the owner or group of the files they are given, after the owner or group they set.
 */
const OWNER_PROGRAMS = ['chgrp', 'chown'];

/**
 * The options of `touch` that take a value in the next word: a date, a time stamp, a file to copy the times of.
 */
const TOUCH_VALUES = ['-d', '-t', '-r', '--date', '--reference'];

/**
 * The options of `truncate` that take a value in the next word: a size, a file to copy the size of.
 */
const TRUNCATE_VALUES = ['-s', '-r', '--size', '--reference'];

/**
 * The actions of `find` that write the list of what it finds into the file in the next word.
 */
const FIND_OUTPUTS = ['-fls', '-fprint', '-fprint0', '-fprintf'];

/**
 * A symbolic mode of `chmod` that takes permissions away (`-w`, `-rwx`), which reads like an option.
 */
const SUBTRACTED_MODE = /^-[rwxXst]+$/u;

/**
 * The option of `chmod`, `chown` and `chgrp` that copies the mode or owner of a file instead of naming it.
 */
const REFERENCE = '--reference=';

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
 * The options of a stream editor that take its script or script file in the next word, or after `=`.
 */
const SCRIPT_OPTIONS = ['-e', '-f', '--expression', '--file'];

/**
 * Whether an argument of a stream editor gives its script: one of {@link SCRIPT_OPTIONS}, or one of the long ones with
 * its value after `=`.
 */
const givesScript = (arg: string) => {
  return (
    Array.contains(SCRIPT_OPTIONS, arg) ||
    Array.some(['--expression=', '--file='], (prefix) => {
      return pipe(arg, String.startsWith(prefix));
    })
  );
};

/**
 * A file a command names to write, as written, with the form that writes it and whether it is removed, moved away or
 * has its mode or owner changed (`removal`), which reaches below a folder and creates no file.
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
 * Whether the argument at an index comes right after one of the given options, as its value.
 */
const follows = (args: readonly string[], index: number, options: readonly string[]) => {
  return Option.exists(Array.get(args, index - 1), (previous) => {
    return Array.contains(options, previous);
  });
};

/**
 * The operands of a command whose given options take a value in the next word, those values left out.
 */
const operandsBeside = (args: readonly string[], valueOptions: readonly string[]) => {
  return operandsOf(
    Array.filter(args, (_, index) => {
      return !follows(args, index, valueOptions);
    }),
  );
};

/**
 * The files `chmod` changes the mode of: its operands after the mode, all of them when the mode is copied from a file
 * (`--reference=`) or reads like an option (`-w`).
 */
const modeTargets = (args: readonly string[]) => {
  const named = Array.some(args, (arg) => {
    return pipe(arg, String.startsWith(REFERENCE)) || SUBTRACTED_MODE.test(arg);
  });

  if (named) {
    return operandsOf(args);
  }

  return Array.drop(operandsOf(args), 1);
};

/**
 * The files `chown` and `chgrp` change the owner of: their operands after the owner, all of them when the owner is
 * copied from a file (`--reference=`).
 */
const ownerTargets = (args: readonly string[]) => {
  if (Array.some(args, String.startsWith(REFERENCE))) {
    return operandsOf(args);
  }

  return Array.drop(operandsOf(args), 1);
};

/**
 * The files `find` writes the list of what it finds into: the word after each of its file-writing actions.
 */
const findOutputs = (args: readonly string[]) => {
  return Array.filter(args, (_, index) => {
    return follows(args, index, FIND_OUTPUTS);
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
 * The files a stream editor edits in place: its operands, the script among them unless `-e` or `-f` gives it, in which
 * case their values are no operands; the empty suffix of BSD `sed -i ''` is none either.
 */
const streamEditorTargets = (args: readonly string[]) => {
  const scripted = Array.some(args, givesScript);

  const withoutScripts = Array.filter(args, (_, index) => {
    return !follows(args, index, SCRIPT_OPTIONS);
  });

  const files = Array.filter(inPlaceOperands(withoutScripts, STREAM_EDITOR_IN_PLACE), String.isNonEmpty);

  if (scripted) {
    return files;
  }

  return Array.drop(files, 1);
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
    programs: ['chmod'],
    removal: true,
    targets: modeTargets,
  },
  {
    programs: OWNER_PROGRAMS,
    removal: true,
    targets: ownerTargets,
  },
  {
    programs: ['touch'],
    removal: false,
    targets: (args) => {
      return operandsBeside(args, TOUCH_VALUES);
    },
  },
  {
    programs: ['truncate'],
    removal: false,
    targets: (args) => {
      return operandsBeside(args, TRUNCATE_VALUES);
    },
  },
  {
    programs: ['find'],
    removal: false,
    targets: findOutputs,
  },
  {
    programs: STREAM_EDITORS,
    removal: false,
    targets: streamEditorTargets,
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
