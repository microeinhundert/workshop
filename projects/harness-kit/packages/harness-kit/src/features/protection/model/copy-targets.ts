import { LookupTable } from '@microeinhundert/effect-kit';
import { argumentGrammar, optionsNamed, programName, readArguments } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Option, pipe, String } from 'effect';

import { operandsOf, UNKNOWN_OPTIONS } from '#src/features/protection/model/operand-words.ts';

/**
 * The programs that write the files they are given: the ones that copy or move onto their last operand.
 */
export const COPYING_PROGRAMS = ['cp', 'install', 'ln', 'rsync'];

/**
 * Whether a program, by its name without a folder, may put one file in the place of another: it moves or copies it.
 */
export const replacesFiles = (program: string) => {
  return Array.contains(['mv', ...COPYING_PROGRAMS], program);
};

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
export const copyDestination = (program: string, args: readonly string[]) => {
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
 * The files a copy or move writes: its destination, and the destination's
 * entry of each source's name, since the destination may be a folder.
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
