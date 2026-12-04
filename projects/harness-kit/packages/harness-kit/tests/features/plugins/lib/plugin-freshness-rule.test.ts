import { assert, layer } from '@effect/vitest';
import { Array, Duration, Effect, Option } from 'effect';

import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import { PLUGIN_FRESHNESS_CONSTRUCTOR } from '#src/features/plugins/lib/plugin-freshness-constructor.ts';
import { cached, pluginSession, pluginStart } from '#tests/helpers/plugin-world.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

layer(SESSION_STATE_LAYER)('PLUGIN_FRESHNESS_CONSTRUCTOR', (it) => {
  it.effect('is a built-in constructor named plugin-freshness that fails open and answers session starts only', () => {
    return Effect.gen(function* () {
      const found = Array.findFirst(BUILT_IN_CONSTRUCTORS, (constructor) => {
        return constructor.name === 'plugin-freshness';
      });

      const rule = yield* Effect.fromResult(PLUGIN_FRESHNESS_CONSTRUCTOR.requireRule({}));

      assert.deepStrictEqual(
        Option.map(found, (constructor) => {
          return constructor.failMode;
        }),
        Option.some('open'),
      );

      assert.deepStrictEqual(rule.events, ['SessionStart']);
    });
  });

  it('takes its Policy timeout from its deadline, leaving room to stop', () => {
    const timeout = PLUGIN_FRESHNESS_CONSTRUCTOR.timeoutFor({
      deadlineMillis: 20_000,
    });

    assert.isTrue(Duration.isGreaterThan(timeout, Duration.seconds(20)));
  });

  it.effect('names a plugin older than the newest version folder beside it, with both versions, the marketplace and the update command', () => {
    return Effect.gen(function* () {
      const session = yield* pluginSession({
        files: cached('acme', 'core', ['0.9.0', '1.0.0']),
        installed: {
          'core@acme': [{ version: '0.9.0' }],
        },
      });

      const context = yield* pluginStart({}, session);

      assert.include(context, '`core`');
      assert.include(context, '0.9.0');
      assert.include(context, '1.0.0');
      assert.include(context, '`acme`');
      assert.include(context, '`claude plugin update core@acme`');
    });
  });

  it.effect('compares the numbers of the versions: 0.9.0 is older than 0.10.0', () => {
    return Effect.gen(function* () {
      const session = yield* pluginSession({
        files: cached('acme', 'core', ['0.9.0', '0.10.0']),
        installed: {
          'core@acme': [{ version: '0.9.0' }],
        },
      });

      const context = yield* pluginStart({}, session);

      assert.include(context, '0.10.0');
    });
  });

  it.effect('adds nothing for a plugin on the newest version', () => {
    return Effect.gen(function* () {
      const session = yield* pluginSession({
        files: cached('acme', 'core', ['0.9.0', '0.10.0']),
        installed: {
          'core@acme': [{ version: '0.10.0' }],
        },
      });

      const quiet = yield* pluginStart({}, session);

      assert.strictEqual(quiet, '');
    });
  });

  it.effect('ignores a version folder that is not a plain version', () => {
    return Effect.gen(function* () {
      const session = yield* pluginSession({
        files: cached('acme', 'core', ['0.9.0', '0.10.0-beta']),
        installed: {
          'core@acme': [{ version: '0.9.0' }],
        },
      });

      const quiet = yield* pluginStart({}, session);

      assert.strictEqual(quiet, '');
    });
  });

  it.effect('ignores a version folder with an orphan marker', () => {
    return Effect.gen(function* () {
      const session = yield* pluginSession({
        files: {
          ...cached('acme', 'core', ['0.9.0', '1.0.0']),
          'plugins/cache/acme/core/1.0.0/.orphaned_at': '1760000000\n',
        },
        installed: {
          'core@acme': [{ version: '0.9.0' }],
        },
      });

      const quiet = yield* pluginStart({}, session);

      assert.strictEqual(quiet, '');
    });
  });

  it.effect('compares with the marketplace checkout when it holds a newer version, named in its marketplace file', () => {
    return Effect.gen(function* () {
      const session = yield* pluginSession({
        files: {
          ...cached('acme', 'core', ['1.0.0']),
          'plugins/marketplaces/acme/.claude-plugin/marketplace.json': {
            name: 'acme',
            plugins: [
              {
                name: 'core',
                source: './plugins/core',
                version: '1.2.0',
              },
            ],
          },
        },
        installed: {
          'core@acme': [{ version: '1.0.0' }],
        },
      });

      const context = yield* pluginStart({}, session);

      assert.include(context, '1.0.0');
      assert.include(context, '1.2.0');
      assert.include(context, 'marketplace');
    });
  });

  it.effect("reads the marketplace version from the plugin's own manifest when the marketplace file names none", () => {
    return Effect.gen(function* () {
      const session = yield* pluginSession({
        files: {
          ...cached('acme', 'core', ['1.0.0']),
          'plugins/marketplaces/acme/.claude-plugin/marketplace.json': {
            name: 'acme',
            plugins: [
              {
                name: 'core',
                source: './plugins/core',
              },
            ],
          },
          'plugins/marketplaces/acme/plugins/core/.claude-plugin/plugin.json': {
            name: 'core',
            version: '1.3.0',
          },
        },
        installed: {
          'core@acme': [{ version: '1.0.0' }],
        },
      });

      const noted = yield* pluginStart({}, session);

      assert.include(noted, '1.3.0');
    });
  });

  it.effect('checks only the plugins it is configured for, by name or by name and marketplace', () => {
    return Effect.gen(function* () {
      const session = yield* pluginSession({
        files: {
          ...cached('acme', 'core', ['1.0.0', '2.0.0']),
          ...cached('acme', 'extra', ['1.0.0', '2.0.0']),
          ...cached('other', 'core', ['1.0.0', '2.0.0']),
        },
        installed: {
          'core@acme': [{ version: '1.0.0' }],
          'core@other': [{ version: '1.0.0' }],
          'extra@acme': [{ version: '1.0.0' }],
        },
      });

      const byName = yield* pluginStart(
        {
          plugins: ['extra'],
        },
        session,
      );

      const byRef = yield* pluginStart(
        {
          plugins: ['core@other'],
        },
        session,
      );

      const all = yield* pluginStart({}, session);

      assert.include(byName, '`claude plugin update extra@acme`');
      assert.notInclude(byName, 'core@');
      assert.include(byRef, '`claude plugin update core@other`');
      assert.notInclude(byRef, 'extra');
      assert.notInclude(byRef, 'core@acme');
      assert.include(all, 'core@acme');
      assert.include(all, 'core@other');
      assert.include(all, 'extra@acme');
    });
  });
});
