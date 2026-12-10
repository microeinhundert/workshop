import { LookupTable } from '@microeinhundert/effect-kit';
import { argumentGrammar, optionsNamed, programName, readArguments } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Number, Option, pipe, String } from 'effect';

import { operandsOf, UNKNOWN_OPTIONS } from '#src/features/protection/model/operand-words.ts';

/**
 * The programs that write the files they are given: the ones that copy or move onto their last operand.
 */
export const COPYING_PROGRAMS = ['cp', 'install', 'ln', 'rsync'];

/**
 * The options that name the folder a copy puts its sources in.
 */
const TARGET_OPTIONS = ['-t', '--target-directory'];

/**
 * The options of the programs that copy, move or link which take a value in the next word, by program; a value that is
 * a folder written to is among {@link TARGET_OPTIONS}. A program without an entry (`rsync`, whose options are many and
 * whose values may name files it writes) is read with every dashed word an option without a value.
 */
const COPY_VALUE_OPTIONS = LookupTable.make<'cp' | 'install' | 'ln' | 'mv', readonly string[]>({
  cp: [...TARGET_OPTIONS, '-S', '--suffix'],
  install: [...TARGET_OPTIONS, '-g', '--group', '-m', '--mode', '-o', '--owner', '-S', '--suffix', '--strip-program'],
  ln: [...TARGET_OPTIONS, '-S', '--suffix'],
  mv: [...TARGET_OPTIONS, '-S', '--suffix'],
});

/**
 * How the arguments of a program that copies, moves or links read.
 */
const copyGrammar = (program: string) => {
  return Option.match(COPY_VALUE_OPTIONS.lookup(program), {
    onNone: Function.constant(UNKNOWN_OPTIONS),
    onSome: (valueOptions) => {
      return argumentGrammar(valueOptions, {
        attached: true,
        clusters: true,
      });
    },
  });
};

/**
 * The folder a copy names with `-t <folder>` or `--target-directory=<folder>`, as its grammar reads it; for a program
 * without a grammar, the word after `-t` or after `=` of `--target-directory`.
 */
const targetFolder = (program: string, args: readonly string[]) => {
  const read = Array.head(optionsNamed(readArguments(args, copyGrammar(program)).options, TARGET_OPTIONS));

  const flagged = pipe(
    Array.findFirstIndex(args, (arg) => {
      return arg === '-t';
    }),
    Option.flatMap((index) => {
      return Array.get(args, index + 1);
    }),
  );

  return Option.orElse(
    Option.flatMap(read, ({ value }) => {
      return value;
    }),
    () => {
      return Option.orElse(flagged, () => {
        return Option.map(Array.findFirst(args, String.startsWith('--target-directory=')), String.slice('--target-directory='.length));
      });
    },
  );
};

/**
 * The destination of a copy or move, which may be a folder, and its sources.
 */
const copyDestination = (program: string, args: readonly string[]) => {
  const operands = operandsOf(args, copyGrammar(program));

  return Option.match(targetFolder(program, args), {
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
export const copyTargets = (args: readonly string[], program: string) => {
  const destination = copyDestination(program, args);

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
 * The sources a move takes away: its operands but the destination, all of them when `-t` names the folder.
 */
export const movedSources = (args: readonly string[], program: string) => {
  return copyDestination(program, args).sources;
};

/**
 * A file a copy, move or link puts a source into, as written: the source and where it may land.
 */
export interface NamedCopy {
  readonly source: string;
  readonly target: string;
}

/**
 * Whether a flag of an `ln` is `-s` (alone or in a cluster such as `-sf`) or `--symbolic`.
 */
const isSymbolicFlag = (flag: string) => {
  return flag === '--symbolic' || /^-[A-Za-z]*s[A-Za-z]*$/u.test(flag);
};

/**
 * Whether a flag of an `ln` is `-r` (alone or in a cluster) or `--relative`.
 */
const isRelativeFlag = (flag: string) => {
  return flag === '--relative' || /^-[A-Za-z]*r[A-Za-z]*$/u.test(flag);
};

/**
 * Whether the arguments of an `ln` make symbolic links (`-s`, also in a cluster such as `-sf`, or `--symbolic`) whose
 * source is not made relative to the working folder by `-r` or `--relative`.
 */
const makesSymbolicLinks = (args: readonly string[]) => {
  const flags = Array.filter(args, String.startsWith('-'));

  return Array.some(flags, isSymbolicFlag) && !Array.some(flags, isRelativeFlag);
};

/**
 * The source of a link as the shell's folder reaches it: a relative source of a symbolic link is read from the folder
 * the link lies in, not from where the command runs.
 */
const sourceFrom = (symbolic: boolean, link: string, source: string) => {
  if (!symbolic || /^[/~]/u.test(source)) {
    return source;
  }

  return pipe(
    link,
    String.lastIndexOf('/'),
    Option.match({
      onNone: Function.constant(source),
      onSome: (slash) => {
        return `${pipe(link, String.slice(0, Number.max(slash, 1)))}/${source}`;
      },
    }),
  );
};

/**
 * The sources a command copies, moves or links, each with the files it may land on (the destination, and the
 * destination's entry of the source's name); the relative source of a symbolic link is read from the link's folder.
 */
export const copiedFiles = (program: string, args: readonly string[]): readonly NamedCopy[] => {
  const name = programName(program);

  if (!Array.contains(['mv', ...COPYING_PROGRAMS], name)) {
    return [];
  }

  const destination = copyDestination(name, args);
  const symbolic = name === 'ln' && makesSymbolicLinks(args);

  return Array.flatMap(Option.toArray(destination.folder), (folder) => {
    return Array.flatMap(destination.sources, (source) => {
      const inside = `${folder}/${programName(source)}`;

      return [
        {
          source: sourceFrom(symbolic, folder, source),
          target: folder,
        },
        {
          source: sourceFrom(symbolic, inside, source),
          target: inside,
        },
      ];
    });
  });
};
