import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { designSystemSuite } from '@microeinhundert/storybook/testing';
import { Array, Effect, FileSystem, Path, pipe, String } from 'effect';

import { brokenTypeSteps } from '#tests/helpers/broken-type-steps.ts';

/**
 * The folder of the Launcher.
 */
const LAUNCHER = `${import.meta.dirname}/../..`;

designSystemSuite({
  directory: LAUNCHER,
  parts: 'src/shared/ui',
  tokens: 'src/shared/ui/tokens.css',
});

/**
 * Every stylesheet below a folder of the Launcher.
 */
const stylesheetsBelow = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const files = yield* fileSystem.readDirectory(path.join(LAUNCHER, folder), {
    recursive: true,
  });

  return yield* Effect.forEach(
    Array.filter(files, String.endsWith('.css')),
    Effect.fnUntraced(function* (file) {
      const text = yield* fileSystem.readFileString(path.join(LAUNCHER, folder, file));

      return {
        file: path.join(folder, file),
        text,
      };
    }),
    {
      concurrency: 8,
    },
  );
});

layer(NodeServices.layer)('The type of the Launcher', (it) => {
  it.effect('is set in whole steps: the font with its width, its spacing and its cut', () => {
    return Effect.gen(function* () {
      const stylesheets = yield* Effect.forEach(['src', '.storybook'], stylesheetsBelow, {
        concurrency: 2,
      });

      const broken = pipe(stylesheets, Array.flatten, brokenTypeSteps);

      assert.isNotEmpty(Array.flatten(stylesheets));
      assert.deepStrictEqual(broken, []);
    });
  });
});
