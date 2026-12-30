import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { COMMAND_LINES_CONSTRUCTOR } from '#src/features/workspace/lib/command-lines-constructor.ts';
import { newViolations } from '#tests/helpers/new-violations.ts';

/**
 * The root manifest of every fixture.
 */
const ROOT = {
  name: 'root',
  workspaces: ['packages/*'],
};

/**
 * A module that runs a command line and that a shell can start.
 */
const PROGRAM = '#!/usr/bin/env node\nCommand.run(command);\n';

/**
 * The message of each Violation of a repository with the given files beside the root manifest.
 */
const messagesIn = Effect.fnUntraced(function* (files: Parameters<typeof newViolations>[1]) {
  const violations = yield* newViolations(COMMAND_LINES_CONSTRUCTOR, {
    'package.json': ROOT,
    ...files,
  });

  return Array.map(violations, ({ message }) => {
    return message;
  });
});

layer(NodeServices.layer)('Command lines', (it) => {
  it.effect('passes a private command line, a wrapper beside it, a published stand-in and calls by name', () => {
    return Effect.gen(function* () {
      const messages = yield* messagesIn({
        'packages/kit/bin/kit.mjs': '#!/usr/bin/env node\n',
        'packages/kit/package.json': {
          bin: {
            kit: 'bin/kit.mjs',
          },
          name: '@demo/kit',
        },
        'packages/kit/src/app/cli/kit-command.ts': "Command.make(\n  'kit',\n);\n",
        'packages/tool/package.json': {
          bin: {
            tool: 'src/app/cli.ts',
            wrapper: 'src/app/wrapper.ts',
          },
          name: '@demo/tool',
          private: true,
          scripts: {
            generate: 'node scripts/generate.ts',
            go: 'tool go && npm run -s build-if-stale --prefix ../kit',
          },
        },
        'packages/tool/README.md': 'Run `npx --no-install tool go`.\n',
        'packages/tool/src/app/cli.ts': PROGRAM,
        'packages/tool/src/app/cli/tool-command.ts': "Command.make('tool');\n",
        'packages/tool/src/app/wrapper.ts': '#!/usr/bin/env node\n',
        'packages/tool/tests/app/cli.test.ts': '',
      });

      assert.deepStrictEqual(messages, []);
    });
  });

  it.effect('reports a command line without a name', () => {
    return Effect.gen(function* () {
      const messages = yield* messagesIn({
        'packages/tool/package.json': {
          name: '@demo/tool',
          private: true,
        },
        'packages/tool/src/app/cli.ts': PROGRAM,
        'packages/tool/src/app/cli/tool-command.ts': "Command.make('tool');\n",
        'packages/tool/tests/app/cli.test.ts': '',
      });

      assert.deepStrictEqual(messages, ['packages/tool/src/app/cli.ts is a command line without a name.']);
    });
  });

  it.effect('reports a name on another module, one no shell can start and one the command does not give itself', () => {
    return Effect.gen(function* () {
      const messages = yield* messagesIn({
        'packages/elsewhere/package.json': {
          bin: {
            elsewhere: 'scripts/run.ts',
          },
          name: '@demo/elsewhere',
          private: true,
        },
        'packages/plain/package.json': {
          bin: {
            plain: 'src/app/cli.ts',
          },
          name: '@demo/plain',
          private: true,
        },
        'packages/plain/src/app/cli.ts': 'Command.run(plainCommand);\n',
        'packages/plain/src/app/cli/plain-command.ts': "Command.make('plain');\n",
        'packages/plain/tests/app/cli.test.ts': '',
        'packages/renamed/package.json': {
          bin: {
            renamed: 'src/app/cli.ts',
          },
          name: '@demo/renamed',
          private: true,
        },
        'packages/renamed/src/app/cli.ts': PROGRAM,
        'packages/renamed/src/app/cli/former-command.ts': "Command.make('former');\n",
        'packages/renamed/tests/app/cli.test.ts': '',
      });

      assert.deepStrictEqual(messages, [
        'The command `elsewhere` of packages/elsewhere starts scripts/run.ts, where no other workspace keeps its command line.',
        'The command `plain` starts packages/plain/src/app/cli.ts, which a shell cannot run by its name.',
        'The `bin` of packages/renamed calls its command `renamed`, but no `Command.make` in its src/app/ does, so its help text names another one.',
      ]);
    });
  });

  it.effect('reports each module of its own src/ that a script starts beside the command line, once', () => {
    return Effect.gen(function* () {
      const messages = yield* messagesIn({
        'packages/tool/package.json': {
          bin: {
            tool: 'src/app/cli.ts',
          },
          name: '@demo/tool',
          private: true,
          scripts: {
            build: 'node tooling/build.ts',
            generate: 'node scripts/generate.ts',
            pack: 'tool fetch && node src/app/package-main.ts',
            'pack:quiet': 'node --no-warnings ./src/app/package-main.ts',
            serve: 'node src/features/serving/lib/serve.ts',
          },
        },
        'packages/tool/src/app/cli.ts': PROGRAM,
        'packages/tool/src/app/cli/tool-command.ts': "Command.make('tool');\n",
        'packages/tool/tests/app/cli.test.ts': '',
      });

      assert.deepStrictEqual(messages, [
        'A script of packages/tool/package.json starts src/app/package-main.ts, a second entry beside the command line of packages/tool.',
        'A script of packages/tool/package.json starts src/features/serving/lib/serve.ts, a second entry beside the command line of packages/tool.',
      ]);
    });
  });

  it.effect('passes a program of a workspace without a command line, as the page generator of a docs app is', () => {
    return Effect.gen(function* () {
      const messages = yield* messagesIn({
        'packages/site/package.json': {
          name: '@demo/site',
          private: true,
          scripts: {
            build: 'node src/app/generate-pages.ts && react-router build',
          },
        },
      });

      assert.deepStrictEqual(messages, []);
    });
  });

  it.effect('reports a command line that no suite starts', () => {
    return Effect.gen(function* () {
      const messages = yield* messagesIn({
        'packages/tool/package.json': {
          bin: {
            tool: 'src/app/cli.ts',
          },
          name: '@demo/tool',
          private: true,
        },
        'packages/tool/src/app/cli.ts': PROGRAM,
        'packages/tool/src/app/cli/tool-command.ts': "Command.make('tool');\n",
        'packages/tool/tests/app/cli/tool-command.test.ts': '',
      });

      assert.deepStrictEqual(messages, ['No suite of packages/tool starts its command line, src/app/cli.ts.']);
    });
  });

  it.effect('passes a group of commands in one module, named after the group, and reports a command elsewhere or under another name', () => {
    return Effect.gen(function* () {
      const messages = yield* messagesIn({
        'packages/loose/package.json': {
          bin: {
            loose: 'src/app/cli.ts',
          },
          name: '@demo/loose',
          private: true,
        },
        'packages/loose/src/app/cli.ts': "#!/usr/bin/env node\nCommand.make('loose');\n",
        'packages/loose/src/app/cli/show-command.ts': "Command.make('set-show');\n",
        'packages/loose/tests/app/cli.test.ts': '',
        'packages/tool/package.json': {
          bin: {
            tool: 'src/app/cli.ts',
          },
          name: '@demo/tool',
          private: true,
        },
        'packages/tool/src/app/cli.ts': PROGRAM,
        'packages/tool/src/app/cli/compare-command.ts': "Command.make('images');\nCommand.make('compare');\n",
        'packages/tool/src/app/cli/tool-command.ts': "Command.make('take');\nCommand.make('tool');\n",
        'packages/tool/tests/app/cli.test.ts': '',
      });

      assert.sameMembers(messages, [
        'packages/loose/src/app/cli.ts makes `loose`, but is not the module of a command it makes.',
        'packages/loose/src/app/cli/show-command.ts makes `set-show`, but is not the module of a command it makes.',
        "packages/tool/src/app/cli/tool-command.ts makes `take`, `tool`, though the module of the command line's own name only lists its subcommands.",
      ]);
    });
  });

  it.effect("reports a call by path in a document, a workflow and a script, and a script that starts another workspace's module", () => {
    return Effect.gen(function* () {
      const messages = yield* messagesIn({
        '.github/workflows/check.yml': 'run: node packages/kit/bin/kit.mjs check\n',
        'CHANGELOG.md': 'It was `node src/app/cli.ts`.\n',
        'packages/tool/package.json': {
          name: '@demo/tool',
          private: true,
          scripts: {
            pretest: 'node ../kit/tooling/build.ts',
            test: 'node --no-warnings src/app/cli.ts test',
          },
        },
        'packages/tool/README.md': 'Run `node src/app/cli.ts go`.\n',
      });

      assert.sameMembers(messages, [
        '.github/workflows/check.yml starts `packages/kit/bin/kit.mjs` by its path.',
        'packages/tool/README.md starts `src/app/cli.ts` by its path.',
        'packages/tool/package.json starts `../kit/tooling/build.ts` by its path.',
        'packages/tool/package.json starts `src/app/cli.ts` by its path.',
      ]);
    });
  });
});
