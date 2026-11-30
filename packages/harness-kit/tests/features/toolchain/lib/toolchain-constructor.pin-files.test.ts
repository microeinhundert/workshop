import { assert, layer } from '@effect/vitest';
import { Effect, Option, Path, type Schema } from 'effect';

import { repository } from '#tests/helpers/project-repositories.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { toolchainStart, toolFolder } from '#tests/helpers/toolchain-world.ts';

/**
 * The options that pin Node's major to `.nvmrc` and Ruby by prefix to `.ruby-version`.
 */
const FILE_PINS: Schema.Json = {
  pins: [
    {
      expectFromFile: '.nvmrc',
      match: 'major',
      name: 'node',
      versionCommand: ['node', '-v'],
    },
    {
      expectFromFile: '.ruby-version',
      match: 'prefix',
      name: 'ruby',
      versionCommand: ['ruby', '-v'],
    },
  ],
};

layer(SESSION_STATE_LAYER)('TOOLCHAIN_CONSTRUCTOR pin files', (it) => {
  it.effect('a pin file with a v or ruby- prefix that the installed tools match adds nothing', () => {
    return Effect.gen(function* () {
      const cwd = yield* repository(Option.none(), {
        '.nvmrc': 'v24\n',
        '.ruby-version': 'ruby-3.3.6\n',
      });

      const tools = yield* toolFolder({
        node: 'v24.1.0',
        ruby: 'ruby 3.3.6p108 (2024-11-05 revision 0) [x86_64-linux]',
      });

      const context = yield* toolchainStart(FILE_PINS, {
        cwd,
        tools,
      });

      assert.strictEqual(context, '');
    });
  });

  it.effect('compares a prefix pin from .ruby-version and a major pin from .nvmrc', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const cwd = yield* repository(Option.none(), {
        '.nvmrc': '24\n',
        '.ruby-version': '3.3\n',
      });

      const accepted = yield* toolFolder({
        node: 'v24.9.0',
        ruby: 'ruby 3.3.6p108',
      });

      const refused = yield* toolFolder({
        node: 'v20.9.0',
        ruby: 'ruby 2.6.10p210',
      });

      const silent = yield* toolchainStart(FILE_PINS, {
        cwd,
        tools: accepted,
      });

      const named = yield* toolchainStart(FILE_PINS, {
        cwd,
        tools: refused,
      });

      assert.strictEqual(silent, '');
      assert.include(named, `node 20.9.0 is installed, but ${path.join(cwd, '.nvmrc')} pins node 24.`);
      assert.include(named, `ruby 2.6.10 is installed, but ${path.join(cwd, '.ruby-version')} pins ruby 3.3.`);
    });
  });

  it.effect('reads the pin from the nearest file up to the repository root, so a session in a subfolder reads the root pin', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* repository(Option.none(), {
        '.nvmrc': '24\n',
        'apps/api/.nvmrc': '20\n',
        'apps/web/package.json': '{}',
      });

      const tools = yield* toolFolder({
        node: 'v20.9.0',
      });

      const web = yield* toolchainStart(FILE_PINS, {
        cwd: path.join(root, 'apps', 'web'),
        tools,
      });

      const api = yield* toolchainStart(FILE_PINS, {
        cwd: path.join(root, 'apps', 'api'),
        tools,
      });

      assert.strictEqual(web, `node 20.9.0 is installed, but ${path.join(root, '.nvmrc')} pins node 24. This session refuses every prompt: install node 24, then start a new session.`);
      assert.strictEqual(api, '');
    });
  });

  it.effect('a pin file that names no version, or no pin file, adds nothing', () => {
    return Effect.gen(function* () {
      const alias = yield* repository(Option.none(), {
        '.nvmrc': 'lts/jod\n',
      });

      const none = yield* repository(Option.none());

      const tools = yield* toolFolder({
        node: 'v20.9.0',
        ruby: 'ruby 2.6.10p210',
      });

      const aliased = yield* toolchainStart(FILE_PINS, {
        cwd: alias,
        tools,
      });

      const unpinned = yield* toolchainStart(FILE_PINS, {
        cwd: none,
        tools,
      });

      assert.strictEqual(aliased, '');
      assert.strictEqual(unpinned, '');
    });
  });

  it.effect('a pinned tool missing from PATH adds nothing even where a pin file names a version', () => {
    return Effect.gen(function* () {
      const cwd = yield* repository(Option.none(), {
        '.nvmrc': '24\n',
        '.ruby-version': '3.3.6\n',
      });

      const tools = yield* toolFolder({});

      const context = yield* toolchainStart(FILE_PINS, {
        cwd,
        tools,
      });

      assert.strictEqual(context, '');
    });
  });

  it.effect('a pin that does not block names the mismatch with its hint', () => {
    return Effect.gen(function* () {
      const cwd = yield* repository(Option.none(), {
        '.ruby-version': '3.3.6\n',
      });

      const tools = yield* toolFolder({
        ruby: 'ruby 3.3.5',
      });

      const options: Schema.Json = {
        pins: [
          {
            blocking: false,
            expectFromFile: '.ruby-version',
            hint: 'Start a new session under the pinned Ruby, through rbenv, mise or asdf.',
            name: 'ruby',
            versionCommand: ['ruby', '-v'],
          },
        ],
      };

      const context = yield* toolchainStart(options, {
        cwd,
        tools,
      });

      assert.include(context, 'pins ruby 3.3.6. Start a new session under the pinned Ruby, through rbenv, mise or asdf.');
    });
  });
});
