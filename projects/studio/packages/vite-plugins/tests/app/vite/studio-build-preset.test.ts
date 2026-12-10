import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { DateTime, Effect, FileSystem, Path } from 'effect';
import { build, resolveConfig } from 'vite-plus';

import { studioBuildPreset } from '#src/app/vite/studio-build-preset.ts';
import { projectOf } from '#tests/helpers/browser-projects.ts';

/**
 * Builds the entry of a project with the preset's CSS and plugins, which write the typings beside the CSS modules.
 */
const buildWithPreset = (root: string, entry: string) => {
  const preset = studioBuildPreset();

  return Effect.promise(() => {
    return build({
      build: {
        rolldownOptions: {
          input: entry,
        },
        write: false,
      },
      configFile: false,
      css: preset.css,
      logLevel: 'silent',
      plugins: [...preset.plugins],
      root,
    });
  });
};

/**
 * An instant to start the clock at.
 */
const START = DateTime.make('2026-11-28T12:00:00.000Z');

layer(NodeServices.layer)('Studio build preset', (it) => {
  it.effect('scopes a class name as its local name and a six-digit hash', () => {
    return Effect.sync(() => {
      assert.deepStrictEqual(studioBuildPreset().css, {
        modules: {
          generateScopedName: '[local]_[hash:6]',
        },
      });
    });
  });

  it.effect('holds the CSS modules plugin alone by default', () => {
    return Effect.sync(() => {
      assert.lengthOf(studioBuildPreset().plugins, 1);
    });
  });

  it.effect('adds the clock and the DevTools defines when it is given them', () => {
    return Effect.gen(function* () {
      const preset = studioBuildPreset({
        clock: {
          start: START,
        },
        devTools: {
          enabled: false,
        },
      });

      const config = yield* Effect.promise(() => {
        return resolveConfig(
          {
            configFile: false,
            logLevel: 'silent',
            plugins: [...preset.plugins],
          },
          'serve',
        );
      });

      assert.strictEqual(config.define?.['import.meta.env.STUDIO_CLOCK_START'], '"2026-11-28T12:00:00.000Z"');
      assert.strictEqual(config.define?.['import.meta.env.STUDIO_DEVTOOLS'], '"false"');
    });
  });

  it.effect('writes a typing of the classes a CSS module declares beside it', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* projectOf({
        'card.module.css': '.card {\n  color: red;\n}\n',
        'entry.ts': "import styles from './card.module.css';\n\nexport const card: string = styles.card;\n",
      });

      yield* buildWithPreset(root, path.join(root, 'entry.ts'));

      const typing = yield* fileSystem.readFileString(path.join(root, 'card.module.css.d.ts'));

      assert.include(typing, 'card');
    });
  });
});
