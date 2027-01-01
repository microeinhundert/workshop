// oxlint-disable eslint/no-restricted-imports -- by path, as harness.config.ts says.

import { DecisionSchema, type HookInput } from '@microeinhundert/harness-kit';
import { Array, Effect, Function, Option, pipe, String, Tuple } from '@microeinhundert/harness-kit/effect';

import { ALLOW, BLANK, COMMAND_START, commandLine, firstCapture, READ_LIMIT } from './bash-calls.ts';

/**
 * The body of a heredoc, with its opening line and its delimiter as the captures that stay: text a command reads, which
 * it does not run. A heredoc a shell reads (`sh`, `bash`, `zsh`) keeps its body, since the shell runs it, and a
 * here-string (`<<<`) is none.
 */
const HEREDOC_BODIES = /(?<!(?:^|[\n;&|(])\s*(?:ba|z)?sh\b[^\n]*)(?<!<)(<<-?\s*(["']?)([A-Za-z_]\w*)\2[^\n]*\n)[\s\S]*?\n[\t ]*\3(?=\n|$)/gu;

/**
 * An option of `node` that loads a module (`-r`, `--import`) or sets a condition, with the next word as its value, as a
 * pattern's source.
 */
const VALUED_NODE_OPTION = `(?:-r|--require|--import|--loader|-C|--conditions)${BLANK}+[^\\s;&|-][^\\s;&|]*`;

/**
 * The options of `node` in front of the one a form looks for, as a pattern's source: each starts with `-`, so the flag
 * of a script's own arguments (`node serve.mjs -p 3000`) is never read as node's.
 */
const NODE_OPTIONS = `(?:(?:${VALUED_NODE_OPTION}|-[^\\s;&|]*)${BLANK}+)*?`;

/**
 * An inline script of `node` up to a point in it, as a pattern's source: quoted, which it stays inside of, or one bare
 * word. Its `\2` is the opening quote, so exactly one group opens in front of it: the one of {@link commonJsForm}.
 */
const INLINE_SCRIPT = '(?:-e|--eval)[\\s=]+(?:(["\'])(?:(?!\\2)[\\s\\S])*?|\\S*?)';

/**
 * What only a CommonJS script holds, as a pattern's source: a call of `require` or `require.resolve`, or
 * `module.exports`.
 */
const COMMONJS_CODE = '\\b(?:require(?:\\.resolve)?\\s*\\(|module\\.exports\\b)';

/**
 * A form in which a command runs CommonJS: its name, and its pattern, which starts where a command starts and holds
 * the stretch of the line that shows the form as its first capture.
 */
const commonJsForm = (form: string, stretch: string) => {
  return Tuple.make(form, new RegExp(`${COMMAND_START}(node${BLANK}+${stretch})`, 'u'));
};

/**
 * The forms in which a command runs CommonJS: `node -p` or `--print`, an inline `node -e` or `--eval` whose script
 * calls `require` or assigns `module.exports` without `--input-type=module`, and `node` on a `.cjs` file. Each stays
 * within one command, so `mkdir -p` after a `node` call and a `node -p` inside a quoted search pattern are none of
 * them.
 */
const COMMONJS_FORMS = [
  commonJsForm('`node -p`', `${NODE_OPTIONS}(?:-pe?|--print)(?=[\\s="']|$)`),
  commonJsForm('`require` or `module.exports` in an inline `node -e`', `(?![^\\n]*--input-type=module)${NODE_OPTIONS}${INLINE_SCRIPT}${COMMONJS_CODE}`),
  commonJsForm('`node` on a `.cjs` file', `${NODE_OPTIONS}[^\\s;&|-][^\\s;&|]*\\.cjs(?=[\\s;&|)"']|$)`),
];

/**
 * How much of the line a refusal quotes.
 */
const QUOTED_STRETCH = 120;

/**
 * The refusal of a command line that runs CommonJS, which names the form, the stretch of the line that shows it and
 * the ES module form of the same command; none for a line that runs none. A heredoc's body is left out of the reading.
 */
const commonJsRefusalOf = (line: string) => {
  const run = pipe(line, String.replaceAll(HEREDOC_BODIES, '$1$3'));

  return Array.findFirst(COMMONJS_FORMS, ([form, pattern]) => {
    return Option.map(firstCapture(run, pattern), (stretch) => {
      return DecisionSchema.cases.Deny.make({
        fix: "Run inline Node as `node --input-type=module -e '…'` (print with `console.log`, import with `await import('…')`, resolve with `import.meta.resolve('…')`), and write a script as `<file>.mjs`.",
        reason: `This command runs CommonJS (${form}, at \`${pipe(stretch, String.slice(0, QUOTED_STRETCH))}\`), and the repository writes ES modules only.`,
      });
    });
  });
};

/**
 * Refuses a Bash command that runs CommonJS (AGENTS.md, "ES modules only"), naming the part that does; every other
 * call passes.
 */
export const esModuleCommandDecision = (input: HookInput) => {
  return pipe(commandLine(input, READ_LIMIT), Option.flatMap(commonJsRefusalOf), Option.getOrElse(Function.constant(ALLOW)), Effect.succeed);
};
