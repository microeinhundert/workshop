import { programName } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Boolean, Function, Match, Option, pipe, Predicate, Result, String } from 'effect';
import type { ChildProcess } from 'effect/process';

import type { Unresolved } from '#src/features/protection/model/write-resolution.ts';

/**
 * The programs whose output is the text they were given, or lines or files of it, unchanged, in the forms the guards
 * read: what they are fed (`echo`, `printf` with a format that holds no directive or numbered escape) or name (`cat`,
 * `head x.py`) is what the interpreter after them runs. Any other stage before an interpreter that reads its code from
 * its input may turn that text into other code (`base64 -d`, `tr`, `rev`, `sed`, `rg`, a recursive `grep`, a `printf`
 * that formats or decodes, an `echo -e` that decodes), which no guard can read.
 */
const PASS_THROUGH = ['cat', 'echo', 'printf', 'head', 'tail', 'tac', 'tee', 'sort', 'uniq', 'grep', 'egrep', 'fgrep'];

/**
 * The programs whose recursive option makes them read the files of the folders they are given, which no operand names.
 */
const SEARCHING_PROGRAMS = ['grep', 'egrep', 'fgrep'];

/**
 * An option of `grep` that searches folders: `-r`, `-R`, a cluster holding them (`-rn`), `--recursive`,
 * `--dereference-recursive`.
 */
const RECURSIVE_OPTION = /^(?:-[A-Za-z]*[rR][A-Za-z]*|--recursive|--dereference-recursive)$/u;

/**
 * A directive of a `printf` format (`%s`, `%b`, `%d`): it builds text from its arguments.
 */
const FORMAT_DIRECTIVE = /%/u;

/**
 * An escape of a `printf` format or an `echo` argument that names a character by its number (`\x70`, `\160`,
 * `\u0069`) or cuts the output short (`\c`), which turns the text into other text than the line holds. Every `echo`
 * counts, not only `echo -e`: the `echo` of `dash`, of `zsh` and of bash with `xpg_echo` decode escapes by default.
 */
const NUMBERED_ESCAPE = /\\[0-7xuUc]/u;

/**
 * An expansion the shell fills in the text of a word (`$F`, `${F}`, `$(…)`, a backtick), whose escapes or directives
 * the line does not hold.
 */
const EXPANSION = /[$`]/u;

/**
 * An option cluster of `echo` that turns on its escapes: `-e`, `-ne`, `-en`.
 */
const ESCAPES_OPTION = /^-[nEe]*e[nEe]*$/u;

/**
 * Why a stage before an interpreter that reads its code from its input is asked about.
 */
const TRANSFORMS_TEXT = 'a stage before an interpreter that reads its code from its input, which may turn the text it is given into other code, so harness-kit cannot read what the interpreter would run';

/**
 * Whether `printf` prints its format as it is given: one that holds no directive, no numbered escape and no expansion,
 * whose escapes and directives the line would not hold.
 */
const printsFormat = (strings: readonly string[]) => {
  return pipe(
    Array.head(Array.dropWhile(strings, String.startsWith('-'))),
    Option.match({
      onNone: Function.constTrue,
      onSome: (format) => {
        return !Array.some([FORMAT_DIRECTIVE, NUMBERED_ESCAPE, EXPANSION], (pattern) => {
          return pattern.test(format);
        });
      },
    }),
  );
};

/**
 * Whether `echo` prints its arguments as they are given: none holds a numbered escape, and, for an `echo -e`, none
 * holds an expansion whose escapes it would decode (`echo -e "$X"`).
 */
const echoesArguments = (strings: readonly string[]) => {
  const decodes = Array.some(Array.takeWhile(strings, String.startsWith('-')), (option) => {
    return ESCAPES_OPTION.test(option);
  });

  return !Array.some(strings, (arg) => {
    return Boolean.some([NUMBERED_ESCAPE.test(arg), decodes && EXPANSION.test(arg)]);
  });
};

/**
 * Whether a stage passes the text it is given on unchanged, in the forms the guards read: a pass-through program, but
 * not a `grep` that searches folders, a `printf` whose format holds a directive, a numbered escape or an expansion, or
 * an `echo` that may decode an escape.
 */
const passesThrough = ({ args, command: program }: ChildProcess.StandardCommand) => {
  const name = programName(program);
  const strings = Array.filter(args, Predicate.isString);

  if (!Array.contains(PASS_THROUGH, name)) {
    return false;
  }

  if (Array.contains(SEARCHING_PROGRAMS, name)) {
    return !Array.some(strings, (arg) => {
      return RECURSIVE_OPTION.test(arg);
    });
  }

  return Match.value(name).pipe(
    Match.when('printf', () => {
      return printsFormat(strings);
    }),
    Match.when('echo', () => {
      return echoesArguments(strings);
    }),
    Match.orElse(Function.constTrue),
  );
};

/**
 * The stages that are no pass-through, as something the guards ask about: they may turn the text they are given into
 * other code.
 */
export const transformedStages = (stages: readonly ChildProcess.StandardCommand[]): readonly Unresolved[] => {
  return Array.filterMap(stages, (stage) => {
    if (passesThrough(stage)) {
      return Result.failVoid;
    }

    return Result.succeed({
      text: programName(stage.command),
      why: TRANSFORMS_TEXT,
    });
  });
};
