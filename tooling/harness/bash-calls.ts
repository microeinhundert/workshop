import { DecisionSchema, type HookInput, HookInputSchema } from '@microeinhundert/harness-kit';
import { Array, Option, pipe, String } from '@microeinhundert/harness-kit/effect';

/**
 * The answer of a Policy that has no objection.
 */
export const ALLOW = DecisionSchema.cases.Allow.make({});

/**
 * The shell syntax that would let a listed command run or write more than itself: an operator, a redirection, a
 * substitution, a variable, quoting or an escape.
 */
export const SHELL_SYNTAX = /[\n"$&'();<>\\`{|}]/u;

/**
 * A space or a tab, as a pattern's source: the blank between two words of one line, which a line break is not.
 */
export const BLANK = '[^\\S\\n]';

/**
 * The words that run the command after them (`if`, `then`, `time`, `env`, `xargs`) with their own options, as a
 * pattern's source.
 */
const RUNNING_WORDS = `(?:(?:if|then|elif|else|while|until|do|time|exec|command|env|nohup|nice|sudo|caffeinate|npx|xargs)(?:${BLANK}+-[^\\s;&|]*)*${BLANK}+)*`;

/**
 * The variables set in front of a program (`CI=true npm …`), as a pattern's source.
 */
const SET_VARIABLES = `(?:[A-Za-z_]\\w*=[^\\s;&|]*${BLANK}+)*`;

/**
 * The folders of a program's path (`/usr/bin/` of `/usr/bin/git`), as a pattern's source.
 */
const PROGRAM_FOLDERS = '(?:[^\\s;&|({!]*/)?';

/**
 * Where a command starts on a line, as a pattern's source: at the line's start or after `;`, `&`, `|`, `(`, `{`, `!`
 * or a line break, past the words that run the command after them, the variables set in front of the program and the
 * folders of the program's path.
 */
export const COMMAND_START = `(?:^|[\\n;&|({!])${BLANK}*${RUNNING_WORDS}${SET_VARIABLES}${PROGRAM_FOLDERS}`;

/**
 * The longest command line the two Policies that search a line for a command read (`es-module-commands` and
 * `worktree-stash`). Their patterns take time that grows with the square of a line's length in the worst case, and a
 * hook that answers late answers nothing, so a longer line passes them unread; both fail open as it is.
 * `missing-script` reads no longer line either, since the kit's shell parser takes a second for a hundred thousand
 * characters.
 */
export const READ_LIMIT = 10_000;

/**
 * The command line a Bash call runs, trimmed; none for a call that runs none, and for a line longer than the limit a
 * caller sets.
 */
export const commandLine = (input: HookInput, limit = Number.POSITIVE_INFINITY) => {
  if (!HookInputSchema.guards.PreToolUse(input)) {
    return Option.none<string>();
  }

  return Option.filter(Option.map(input.toolInput.command, String.trim), (line) => {
    return line.length <= limit;
  });
};

/**
 * Whether any of the patterns matches a text.
 */
export const matchesAny = (patterns: readonly RegExp[]) => {
  return (text: string) => {
    return Array.some(patterns, (pattern) => {
      return pattern.test(text);
    });
  };
};

/**
 * The first capture of a pattern's match in a text; none where the pattern does not match or captured nothing.
 */
export const firstCapture = (text: string, pattern: RegExp) => {
  return pipe(
    text,
    String.match(pattern),
    Option.flatMapNullishOr((match) => {
      return match[1];
    }),
  );
};
