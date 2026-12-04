import { assert, layer } from '@effect/vitest';
import { temporaryDirectory, writeFiles } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, Path } from 'effect';

import { cached, pluginSession, pluginStart, pluginStartWith } from '#tests/helpers/plugin-world.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

layer(SESSION_STATE_LAYER)('PLUGIN_FRESHNESS_CONSTRUCTOR reads the installs of the session', (it) => {
  it.effect('skips an install with a version that is not plain, and installs of another project', () => {
    return Effect.gen(function* () {
      const session = yield* pluginSession({
        files: cached('acme', 'core', ['2.0.0']),
        installed: {
          'core@acme': [
            { version: 'main' },
            {
              projectPath: '/somewhere/else',
              scope: 'project',
              version: '1.0.0',
            },
          ],
        },
      });

      const quiet = yield* pluginStart({}, session);

      assert.strictEqual(quiet, '');
    });
  });

  it.effect('checks an install made for the session’s own project', () => {
    return Effect.gen(function* () {
      const probe = yield* pluginSession({});

      const session = yield* pluginSession({
        files: cached('acme', 'core', ['1.0.0', '2.0.0']),
        installed: {
          'core@acme': [
            {
              projectPath: probe.cwd,
              scope: 'project',
              version: '1.0.0',
            },
          ],
        },
      });

      const own = yield* pluginStart(
        {},
        {
          config: session.config,
          cwd: probe.cwd,
        },
      );

      assert.include(own, '2.0.0');
    });
  });

  it.effect('adds nothing for an install outside the cache, as a plugin loaded from a folder', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const config = yield* temporaryDirectory();
      const cwd = yield* temporaryDirectory();

      yield* writeFiles(config, {
        ...cached('acme', 'core', ['1.0.0', '2.0.0']),
        'plugins/installed_plugins.json': {
          plugins: {
            'core@acme': [
              {
                installPath: path.join(config, 'elsewhere', 'core', '1.0.0'),
                scope: 'user',
                version: '1.0.0',
              },
            ],
          },
          version: 2,
        },
      });

      const quiet = yield* pluginStart(
        {},
        {
          config,
          cwd,
        },
      );

      assert.strictEqual(quiet, '');
    });
  });

  it.effect('adds nothing without a configuration folder, a registry or a cache, and for a registry of another shape', () => {
    return Effect.gen(function* () {
      const nothing = yield* pluginSession({});

      const unreadable = yield* pluginSession({
        files: {
          'plugins/installed_plugins.json': 'not json {',
        },
      });

      const other = yield* pluginSession({
        files: {
          'plugins/installed_plugins.json': {
            plugins: ['core'],
          },
        },
      });

      const uncached = yield* pluginSession({
        installed: {
          'core@acme': [{ version: '1.0.0' }],
        },
      });

      const contexts = yield* Effect.forEach(
        [nothing, unreadable, other, uncached],
        (session) => {
          return pluginStart({}, session);
        },
        {
          concurrency: 1,
        },
      );

      const unset = yield* pluginStartWith({}, nothing, {});

      assert.deepStrictEqual(contexts, ['', '', '', '']);
      assert.strictEqual(unset, '');
    });
  });

  it.effect('reads ~/.claude when CLAUDE_CONFIG_DIR is not set', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const home = yield* temporaryDirectory();
      const cwd = yield* temporaryDirectory();
      const config = path.join(home, '.claude');

      yield* writeFiles(config, {
        ...cached('acme', 'core', ['1.0.0', '2.0.0']),
        'plugins/installed_plugins.json': {
          plugins: {
            'core@acme': [
              {
                installPath: path.join(config, 'plugins', 'cache', 'acme', 'core', '1.0.0'),
                scope: 'user',
                version: '1.0.0',
              },
            ],
          },
          version: 2,
        },
      });

      const noted = yield* pluginStartWith(
        {},
        {
          config,
          cwd,
        },
        {
          HOME: home,
        },
      );

      assert.include(noted, '2.0.0');
    });
  });
});
