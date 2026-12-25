import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Effect, pipe, String } from 'effect';

import { IN_MAIN, isPassed, isRefusedFor, strays } from '#tests/helpers/repository-policies.ts';

/**
 * How long a case may run: one bundled hook run per command, on a loaded machine.
 */
const CASE_TIMEOUT = 120_000;

/**
 * Commands that ask `node` to print a value, `-p` in each of its spellings: at the start of the line or of a command in
 * it, behind the words that run a command after them, variables set in front of it, a path or options of its own.
 */
const PRINT_COMMANDS = [
  'node -p 1',
  'node --print 1',
  'FOO=1 node -pe 1',
  'node -p"1"',
  'cd x && node -p 1',
  'a;node --print 1',
  'echo x | node -p 1',
  'echo $(node -p 1)',
  'true\n\n  node -p 1',
  '! node -p 1',
  '{ node -p 1; }',
  'if true; then node -p 1; fi',
  'if node -p 1; then echo; fi',
  'while node -p 1; do true; done',
  'time node -p 1',
  'exec node -p 1',
  'sudo node -p 1',
  'npx node -p 1',
  'npx -y node -p 1',
  'env node -p 1',
  'env -i node -p 1',
  'env FOO=1 node -p 1',
  'FOO=1 node -p 1',
  `PORT=\${PORT} node -p 1`,
  '/usr/local/bin/node -p 1',
  'node --import ./register.mjs -p 1',
];

/**
 * A heredoc a shell reads, which runs its body.
 */
const SHELL_HEREDOC = unindent`
  bash <<'EOF'
  node -p 1
  EOF
`;

/**
 * A here-string, after which the next line is a command of its own.
 */
const HERE_STRING = unindent`
  cat <<<EOF
  node -p 1
  EOF
`;

/**
 * Commands whose inline script calls `require` or assigns `module.exports`.
 */
const INLINE_COMMANDS = [`node -e "require('fs')"`, `node -e "const fs = require('fs'); fs.readFileSync('a')"`, `node --no-warnings -e "require.resolve('x')"`, `node -e 'module.exports = 1'`];

/**
 * Commands that run a `.cjs` file.
 */
const FILE_COMMANDS = ['node x.cjs', 'node "x.cjs"', 'ls\nnode x.cjs', 'A=$(pwd) node x.cjs', 'node -r ./setup.mjs x.cjs', 'find . | xargs -n1 node x.cjs'];

/**
 * Commands that run ES modules only, among them ones whose script takes a `-p`, a `.cjs` file or a file named after
 * `require` as its own argument.
 */
const MODULE_COMMANDS = [
  'node scratch.mjs',
  'mkdir -p dir && node a.mjs',
  `node --input-type=module -e "require('fs')"`,
  `node --input-type=module -e "console.log(1)"`,
  `node --input-type=module -e 'console.log(1)'`,
  'node serve.mjs -p 3000',
  'node --watch serve.mjs -p 3000',
  'node --import ./register.mjs serve.mjs -p 3000',
  'node tool.mjs fixtures/a.cjs',
  'node tool.mjs tests/require-order.test.ts',
];

/**
 * Commands in which a later command of the line has the `-p` or the `.cjs` file.
 */
const LATER_COMMANDS = ['node a.mjs; mkdir -p dir', 'node a.mjs && tsc -p tsconfig.json', 'node a.mjs\nmkdir -p dir', 'echo "$IN" | node --cpu-prof cli.mjs hook; mkdir -p $S', 'node a.mjs && cp a.cjs b', 'node a.mjs\ncp a.cjs b'];

/**
 * Commands that name `node -p` or `require` in a text they print, search for or send, and run neither.
 */
const NAMING_COMMANDS = ['echo node -p', 'echo if node -p', 'find . -name node -print', 'grep -n "node -p" harness.config.ts', 'git grep -n "require(" -- src', "gh api repos/o/r/issues/1/comments -f body='use `node -p` never'"];

/**
 * A command that writes an ES module to a file through a heredoc: imports, a template literal that names `node -p`, a
 * line that reads as a command of its own, and a top-level `await`.
 */
const MODULE_HEREDOC = unindent`
  cat > /tmp/x.mjs <<'EOF'
  import fs from 'node:fs';
  const text = \`node -p 1\`;
  node -p 1
  await fs.promises.readFile(text);
  EOF
`;

/**
 * A command that runs `node -p` in backticks, which the Policy lets pass: it reads a line without a shell parser and
 * takes backticks for the code span of a quoted text, the commoner case (the last of {@link NAMING_COMMANDS}, #2780).
 */
const BACKTICK_COMMAND = 'echo `node -p 1`';

/**
 * A command past the longest line the Policy reads (`READ_LIMIT` of the configuration, 10,000 characters).
 */
const UNREAD_COMMAND = `node -p 1 ${pipe('x', String.repeat(10_001))}`;

layer(NodeServices.layer, {
  excludeTestServices: true,
})("The repository's es-module-commands Policy", (it) => {
  it.effect.each([
    {
      commands: PRINT_COMMANDS,
      form: '`node -p`',
      kind: 'node -p, wherever the line runs it',
    },
    {
      commands: [SHELL_HEREDOC, HERE_STRING],
      form: '`node -p`',
      kind: 'node -p in a heredoc a shell runs, and after a here-string',
    },
    {
      commands: INLINE_COMMANDS,
      form: '`require` or `module.exports` in an inline `node -e`',
      kind: 'an inline script in CommonJS',
    },
    {
      commands: FILE_COMMANDS,
      form: '`node` on a `.cjs` file',
      kind: 'node on a .cjs file',
    },
  ])(
    'refuses a command that runs CommonJS and names the form: $kind',
    ({ commands, form }) => {
      return Effect.gen(function* () {
        const passed = yield* strays(IN_MAIN, commands, isRefusedFor(`This command runs CommonJS (${form}, at `));

        assert.deepStrictEqual(passed, []);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect.each([
    {
      commands: MODULE_COMMANDS,
      kind: 'one that runs ES modules',
    },
    {
      commands: LATER_COMMANDS,
      kind: 'one whose later command has the option or the file',
    },
    {
      commands: NAMING_COMMANDS,
      kind: 'one that only names CommonJS',
    },
    {
      commands: [MODULE_HEREDOC],
      kind: 'one that writes an ES module through a heredoc',
    },
    {
      commands: [BACKTICK_COMMAND],
      kind: 'one that runs it in backticks, which it takes for a code span',
    },
    {
      commands: [UNREAD_COMMAND],
      kind: 'one that runs it in a line too long to read',
    },
  ])(
    'lets a command in which it finds no CommonJS pass: $kind',
    ({ commands }) => {
      return Effect.gen(function* () {
        const refused = yield* strays(IN_MAIN, commands, isPassed);

        assert.deepStrictEqual(refused, []);
      });
    },
    CASE_TIMEOUT,
  );
});
