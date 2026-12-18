import { argumentGrammar, optionsNamed, type ParsedOption, programName, readArguments } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Option, pipe, Result, String } from 'effect';

import { COPYING_PROGRAMS, copyTargets, movedSources } from '#src/features/protection/model/copy-targets.ts';
import { operandsOf } from '#src/features/protection/model/operand-words.ts';
import { launchedCommand } from '#src/shared/model/package-launchers.ts';

/**
 * The programs that remove or overwrite the files they are given.
 */
const REMOVING_PROGRAMS = ['rm', 'rmdir', 'unlink'];

/**
 * The programs that change the owner or group of the files they are given, after the owner or group they set.
 */
const OWNER_PROGRAMS = ['chgrp', 'chown'];

/**
 * The options of `touch` that take a value in the next word: a date, a time stamp, a file to copy the times of.
 */
const TOUCH_GRAMMAR = argumentGrammar(['-d', '-t', '-r', '--date', '--reference']);

/**
 * The options of `truncate` that take a value in the next word: a size, a file to copy the size of.
 */
const TRUNCATE_GRAMMAR = argumentGrammar(['-s', '-r', '--size', '--reference']);

/**
 * The options of `shred` that take a value in the next word: a count, a size, a file to read random bytes from.
 */
const SHRED_GRAMMAR = argumentGrammar(['-n', '-s', '--iterations', '--size', '--random-source']);

/**
 * The options of `sort` that take a value in the next word, in its own word after `=` (long) or right after the letter
 * (short): the file it writes its output into (`-o`), and a key, separator, buffer size, temporary folder, compression
 * program, or file to read names or random bytes from, which are no operands.
 */
const SORT_GRAMMAR = argumentGrammar(['-o', '-k', '-t', '-S', '-T', '--output', '--key', '--field-separator', '--buffer-size', '--temporary-directory', '--compress-program', '--files0-from', '--random-source', '--parallel', '--batch-size', '--sort'], {
  attached: true,
});

/**
 * The options of `sort` that name the file it writes its output into.
 */
const SORT_OUTPUTS = ['-o', '--output'];

/**
 * The options of `chmod`, `chown` and `chgrp` that take a value in the next word: the file to copy the mode or owner of
 * and, for `chown` and `chgrp`, the owner a file must have to be changed.
 */
const REFERENCE_GRAMMAR = argumentGrammar(['--reference', '--from']);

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
const REFERENCE = '--reference';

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
 * The options of a stream editor that take a value in the next word: its script or script file, and its line length.
 */
const STREAM_EDITOR_GRAMMAR = argumentGrammar([...SCRIPT_OPTIONS, '-l', '--line-length']);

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
 * A file a command names to write, as written, with the form that writes it.
 */
export interface NamedWrite {
  readonly file: string;
  readonly form: string;
  /**
   * Whether the file is removed, moved away or has its mode or owner changed, which reaches below a folder and creates
   * no file.
   */
  readonly removal: boolean;
}

/**
 * Whether the argument at an index comes right after one of the given options, as its value.
 */
const follows = (args: readonly string[], index: number, options: readonly string[]) => {
  return Option.exists(Array.get(args, index - 1), (previous) => {
    return Array.contains(options, previous);
  });
};

/**
 * Whether the options of `chmod`, `chown` or `chgrp` give the mode or owner as a file to copy it from.
 */
const givesReference = (options: readonly ParsedOption[]) => {
  return Array.isReadonlyArrayNonEmpty(optionsNamed(options, [REFERENCE]));
};

/**
 * The files `chmod` changes the mode of: its operands after the mode, all of them when the mode is copied from a file
 * (`--reference=`) or reads like an option (`-w`).
 */
const modeTargets = (args: readonly string[]) => {
  const { operands, options } = readArguments(args, REFERENCE_GRAMMAR);

  const named =
    givesReference(options) ||
    Array.some(args, (arg) => {
      return SUBTRACTED_MODE.test(arg);
    });

  if (named) {
    return operands;
  }

  return Array.drop(operands, 1);
};

/**
 * The files `chown` and `chgrp` change the owner of: their operands after the owner, all of them when the owner is
 * copied from a file (`--reference=`).
 */
const ownerTargets = (args: readonly string[]) => {
  const { operands, options } = readArguments(args, REFERENCE_GRAMMAR);

  if (givesReference(options)) {
    return operands;
  }

  return Array.drop(operands, 1);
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
 * The files `sort` writes: the value of each `-o` and `--output`, however it is written.
 */
const sortOutputs = (args: readonly string[]) => {
  return pipe(
    optionsNamed(readArguments(args, SORT_GRAMMAR).options, SORT_OUTPUTS),
    Array.map(({ value }) => {
      return value;
    }),
    Array.getSomes,
  );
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
  const { operands, options } = readArguments(args, STREAM_EDITOR_GRAMMAR);

  const inPlace = Array.some(options, ({ name }) => {
    return STREAM_EDITOR_IN_PLACE.test(name);
  });

  const files = inPlace ? Array.filter(operands, String.isNonEmpty) : [];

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
  readonly targets: (args: readonly string[], program: string) => readonly string[];
}[] = [
  {
    programs: ['tee'],
    removal: false,
    targets: (args) => {
      return operandsOf(args);
    },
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
    targets: movedSources,
  },
  {
    programs: REMOVING_PROGRAMS,
    removal: true,
    targets: (args) => {
      return operandsOf(args);
    },
  },
  {
    programs: ['shred'],
    removal: true,
    targets: (args) => {
      return operandsOf(args, SHRED_GRAMMAR);
    },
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
      return operandsOf(args, TOUCH_GRAMMAR);
    },
  },
  {
    programs: ['truncate'],
    removal: false,
    targets: (args) => {
      return operandsOf(args, TRUNCATE_GRAMMAR);
    },
  },
  {
    programs: ['sort'],
    removal: false,
    targets: sortOutputs,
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
 * Every program `argvTargets` reads a write from, each once: the hook path's `WRITE_MARKER` names each of them, since
 * it decides which commands are parsed at all.
 */
export const WRITING_PROGRAM_NAMES: readonly string[] = Array.dedupe(
  Array.flatMap(WRITING_PROGRAMS, ({ programs }) => {
    return programs;
  }),
);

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

    return Array.map(targets(args, name), (file): NamedWrite => {
      return {
        file,
        form: name,
        removal,
      };
    });
  });
};
