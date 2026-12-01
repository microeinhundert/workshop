import { invocations, type Location, parse, programName } from '@studio/shell-syntax';
import { Array, Function, Match, Option, pipe, Predicate, Record, RegExp, Result, String } from 'effect';
import { ChildProcess } from 'effect/process';

import type { FileWrite } from '#src/features/protection/model/protected-areas.ts';
import { type SubstitutedWrite, substitutedWrites, type WritingRedirection, writingRedirections } from '#src/features/protection/model/redirection-targets.ts';
import { hiddenArithmetic } from '#src/shared/model/hidden-arithmetic.ts';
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
 * What the hook reads of a Bash command: the files it would write, the redirections whose target a substitution
 * builds, a value it evaluates as arithmetic that hides a command substitution (`hiddenArithmetic`), and, when the
 * parser could not read all of it, the raw text, which a guard then matches and says so.
 */
export interface ShellWrites {
  readonly hidden: Option.Option<string>;
  readonly substituted: readonly SubstitutedWrite[];
  readonly unparsed: Option.Option<string>;
  readonly writes: readonly FileWrite[];
}

/**
 * A file a command names to write, as written, with the form that writes it and whether it is removed or moved away.
 */
interface NamedWrite {
  readonly file: string;
  readonly form: string;
  readonly removal: boolean;
}

/**
 * A path joined onto a folder and normalised, as the shell resolves a relative path: `.` and `..` resolved, slashes
 * collapsed.
 */
const resolvePath = (folder: string, file: string) => {
  const joined = pipe(file, String.startsWith('/')) ? file : `${folder}/${file}`;

  const written = pipe(joined, String.split('/'));

  const kept = Array.reduce(written, Array.empty<string>(), (parts, segment) => {
    return Match.value(segment).pipe(
      Match.when('..', () => {
        return Array.dropRight(parts, 1);
      }),
      Match.whenOr('', '.', Function.constant(parts)),
      Match.orElse(() => {
        return Array.append(parts, segment);
      }),
    );
  });

  return `/${Array.join(kept, '/')}`;
};

/**
 * An argument with a leading `~` and the variables of the line's environment (`$NAME`, `${NAME}`) expanded; a variable
 * it does not know stays.
 */
const expanded = (location: Location, text: string) => {
  const home = Record.get(location.environment, 'HOME');

  const withHome = Option.match(home, {
    onNone: Function.constant(text),
    onSome: (folder) => {
      return pipe(text, String.replace(/^~(?=\/|$)/u, folder));
    },
  });

  return Array.reduce(Record.toEntries(location.environment), withHome, (current, [name, value]) => {
    const escaped = RegExp.escape(name);

    return pipe(current, String.replaceAll(new RegExp.RegExp(`\\$(?:\\{${escaped}\\}|${escaped}(?![A-Za-z0-9_]))`, 'gu'), value));
  });
};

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
const argvTargets = (program: string, args: readonly string[]): readonly NamedWrite[] => {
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

/**
 * The files the commands a line would run write, a pipe's commands one by one, each resolved from the folder its
 * command runs in (the line's own when the parser cannot follow it).
 */
const commandWrites = (command: ChildProcess.Command, location: Location): readonly FileWrite[] => {
  if (ChildProcess.isPipedCommand(command)) {
    return [...commandWrites(command.left, location), ...commandWrites(command.right, location)];
  }

  const folder = command.options.cwd ?? location.cwd;

  const args = Array.filterMap(command.args, (arg) => {
    if (!Predicate.isString(arg)) {
      return Result.failVoid;
    }

    return Result.succeed(expanded(location, arg));
  });

  return Array.map(argvTargets(command.command, args), ({ file, form, removal }) => {
    return {
      form,
      path: resolvePath(folder, file),
      removal,
    };
  });
};

/**
 * The files the given writing redirections write, each resolved from the folder its command runs in; a target whose value the
 * parser cannot tell is resolved as written from the line's folder.
 */
const redirectionWrites = (redirections: readonly WritingRedirection[], location: Location): readonly FileWrite[] => {
  return Array.map(redirections, ({ form, path, target }) => {
    return {
      form,
      path: Option.getOrElse(path, () => {
        return resolvePath(location.cwd, expanded(location, target));
      }),
      removal: false,
    };
  });
};

/**
 * The files a Bash command would write when run from `location`: through redirections (`>`, `>>`, `&>`, `>|`, also in
 * substitutions, groups and the scripts of `sh -c` and `eval`), `tee`, an in-place edit (`sed -i`, `perl -pi`), a copy or
 * move (`cp`, `mv`, `install`, `rsync`, `ln`, `dd of=`) and a removal (`rm`, `truncate`, `shred`), and the
 * redirections whose target a substitution builds. Text the parser cannot read completely gives what it recovered and
 * the raw text.
 */
export const shellWrites = (command: string, location: Location): ShellWrites => {
  const result = parse(command);
  const redirections = writingRedirections(result.script, location);
  const found = invocations(result.script, location);

  return {
    hidden: hiddenArithmetic(result.script, result.source, found),
    substituted: substitutedWrites(result.script, redirections),
    unparsed: Option.as(Option.liftPredicate(result, Predicate.isTagged('Partial')), command),
    writes: [
      ...redirectionWrites(redirections, location),
      ...Array.flatMap(found, ({ command: run }) => {
        return commandWrites(run, location);
      }),
    ],
  };
};
