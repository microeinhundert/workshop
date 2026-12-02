import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Path } from 'effect';
import { build } from 'vite-plus';

import { STUDIO_CSS, studioCssModules } from '#src/app/vite/css-modules.ts';
import { projectOf } from '#tests/helpers/browser-projects.ts';

/**
 * Builds the entry of a project with the plugin, which writes the typings beside the CSS modules.
 */
const buildWithPlugin = (root: string, entry: string) => {
  return Effect.promise(() => {
    return build({
      build: {
        rolldownOptions: {
          input: entry,
        },
        write: false,
      },
      configFile: false,
      css: STUDIO_CSS,
      logLevel: 'silent',
      plugins: [studioCssModules()],
      root,
    });
  });
};

layer(NodeServices.layer)('CSS modules', (it) => {
  it('scopes a class name as its local name and a six-digit hash', () => {
    assert.deepStrictEqual(STUDIO_CSS, {
      modules: {
        generateScopedName: '[local]_[hash:6]',
      },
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

      yield* buildWithPlugin(root, path.join(root, 'entry.ts'));

      const typing = yield* fileSystem.readFileString(path.join(root, 'card.module.css.d.ts'));

      assert.include(typing, 'card');
    });
  });
});
