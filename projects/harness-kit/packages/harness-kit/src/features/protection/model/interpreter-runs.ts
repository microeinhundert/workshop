import { programName } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Option, pipe, String } from 'effect';

import { resolvePath } from '#src/features/protection/model/write-resolution.ts';

/**
 * The language interpreters whose script or inline code `self-protection` reads for the files it names: Python, Node,
 * Ruby, Perl, PHP and the TypeScript runners.
 */
const INTERPRETER_PROGRAM = /^(?:python[0-9.]*|pypy[0-9.]*|node(?:js)?|bun|tsx|ts-node|ruby|perl|php|lua)$/u;

/**
 * An option that gives the interpreter its code as the next argument: `-c`, `-e`, `-p`, `-r`, `-E`, a cluster holding
 * one (`-pe`, `-ne`), `--eval` and `--print`.
 */
const INLINE_OPTION = /^(?:-[A-Za-z]*[cepEr][A-Za-z]*|--eval|--print)$/u;

/**
 * What an interpreter a command runs would execute that the line holds or names: the program, the inline code its
 * arguments hold (all of them, when an option gives code), the script file it runs as an absolute path, and whether it
 * reads its code from its input (no script, or `-`), which a heredoc or a pipe feeds.
 */
export interface InterpreterRun {
  readonly inline: Option.Option<string>;
  readonly program: string;
  readonly script: Option.Option<string>;
  readonly stdin: boolean;
}

/**
 * The script an interpreter runs, as the first argument that is no option: none when it runs inline code or reads its
 * code from its input (`-`).
 */
const scriptOperand = (name: string, args: readonly string[], inline: boolean) => {
  return pipe(
    args,
    Array.dropWhile((arg) => {
      return pipe(arg, String.startsWith('-')) && arg !== '-';
    }),
    Array.head,
    Option.filter(() => {
      return !inline;
    }),
    Option.filter((arg) => {
      return arg !== '-';
    }),
    Option.filter((arg) => {
      return !(name === 'bun' && arg === 'run');
    }),
  );
};

/**
 * What the given command of a line runs, if it is a language interpreter: its code as the line holds it, from the
 * folder it runs in.
 */
export const interpreterRun = (program: string, args: readonly string[], folder: string): Option.Option<InterpreterRun> => {
  const name = programName(program);

  if (!INTERPRETER_PROGRAM.test(name)) {
    return Option.none();
  }

  const inline = Array.some(args, (arg) => {
    return INLINE_OPTION.test(arg);
  });

  const operand = scriptOperand(name, args, inline);

  return Option.some({
    inline: inline ? Option.some(Array.join(args, ' ')) : Option.none(),
    program: name,
    script: Option.map(operand, (file) => {
      return resolvePath(folder, file);
    }),
    stdin: !inline && Option.isNone(operand),
  });
};
