import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Path } from 'effect';

import { partsWithoutStories } from '#src/shared/model/parts-without-stories.ts';
import { rawStyleValues } from '#src/shared/model/raw-style-values.ts';

/**
 * Where a contributor's design system lies, as paths from its folder.
 */
interface DesignSystem {
  /**
   * The folder of the contributor (`import.meta.dirname` of its root).
   */
  readonly directory: string;
  /**
   * The folder of its shared parts, each of which has stories.
   */
  readonly parts: string;
  /**
   * The stylesheets of its parts, which take every colour, size and duration from a token. The file that defines the
   * tokens is none of them.
   */
  readonly styles: readonly string[];
}

/**
 * Registers the checks of a contributor's design system: a shared part without stories fails, and so does a colour, a
 * size or a duration that a part's stylesheet writes out in place of a token.
 */
export const designSystemSuite = ({ directory, parts, styles }: DesignSystem): void => {
  layer(NodeServices.layer)('The design system', (it) => {
    it.effect('has stories for every shared part', () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;

        const files = yield* fileSystem.readDirectory(path.join(directory, parts), {
          recursive: true,
        });

        assert.isNotEmpty(files);
        assert.deepStrictEqual(partsWithoutStories(files), []);
      });
    });

    it.effect.each(Array.fromIterable(styles))('takes every colour, size and duration of %s from a token', (stylesheet) => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const text = yield* fileSystem.readFileString(path.join(directory, stylesheet));

        assert.deepStrictEqual(rawStyleValues(text), []);
      });
    });
  });
};
