import { type Invocation, programName } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Option, pipe, Predicate, Record } from 'effect';

import { rawSegments } from '#src/features/command/model/command-call.ts';
import { standardCommands } from '#src/shared/model/command-words.ts';

/**
 * The shell's builtins that set, export or remove a variable as a command: `export PATH=…`, `unset NODE_OPTIONS`.
 */
const ASSIGNING_BUILTINS = ['declare', 'export', 'local', 'readonly', 'typeset', 'unset'];

/**
 * A `NAME=value` word, as an assignment opens a command or stands on its own.
 */
const ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/u;

/**
 * The shell's words that may stand before a command's own words: a group's brace, a negation and the keywords of
 * conditions and loops.
 */
const COMMAND_OPENERS = ['!', 'do', 'elif', 'else', 'if', 'then', 'time', 'until', 'while', '{'];

/**
 * Whether a line's text opens a command with an assignment (`PATH=… npm …`, `PATH=…;` on its own, also in a
 * substitution, a group or a condition): the text is split as a line the parser cannot read is, at `;`, `&`, `|`,
 * parentheses, backticks and newlines, and a part whose first word assigns counts. Read on the raw text, a quoted
 * `; NAME=…` counts too, which only refuses more.
 */
const opensWithAssignment = (source: string) => {
  return Array.some(rawSegments(source), (words) => {
    return pipe(
      Array.dropWhile(words, (word) => {
        return Array.contains(COMMAND_OPENERS, word);
      }),
      Array.head,
      Option.exists((word) => {
        return ASSIGNMENT.test(word);
      }),
    );
  });
};

/**
 * Whether a command the parser read runs in an environment the line changes: `NAME=value` before it or through `env`
 * (`env -i` included), or it is one of the {@link ASSIGNING_BUILTINS}.
 */
const changesEnvironment = (invocation: Invocation) => {
  return Array.some(standardCommands(invocation.command), (command) => {
    const assigned = pipe(Option.fromUndefinedOr(command.options.env), Option.exists(Predicate.not(Record.isEmptyRecord)));

    return Array.contains([assigned, command.options.extendEnv === false, Array.contains(ASSIGNING_BUILTINS, programName(command.command))], true);
  });
};

/**
 * Whether a command runs from a script a wrapper runs (`sh -c`, `eval`, a shell reading a heredoc or a pipe): the
 * script's own assignments are not in the line's syntax tree, so such a command counts as one that may run in a changed
 * environment.
 */
const runsFromScript = (invocation: Invocation) => {
  return Array.some(invocation.wrappers, ({ runs }) => {
    return runs !== 'command';
  });
};

/**
 * Whether a Bash command line may set a variable for the commands it runs: a command its text opens with an assignment,
 * a command run through `env` or with `NAME=value` before it, an assigning builtin, or a command run from a script a
 * wrapper runs (`sh -c 'PATH=…; …'`), whose assignments the line does not show.
 */
export const assignsVariables = (source: string, read: readonly Invocation[]) => {
  return Array.contains([opensWithAssignment(source), Array.some(read, changesEnvironment), Array.some(read, runsFromScript)], true);
};
