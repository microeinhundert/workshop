import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Function, Path, pipe, Result, String } from 'effect';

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
   * The folder of its shared parts, each of which has stories. Every stylesheet in it takes every colour, size and
   * duration from a token.
   */
  readonly parts: string;
  /**
   * The stylesheet that defines the tokens, which alone writes them out.
   */
  readonly tokens: string;
}

/**
 * Every file of the folder of the parts, by its path from it.
 */
const partFiles = Effect.fn('partFiles')(function* ({ directory, parts }: DesignSystem) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readDirectory(path.join(directory, parts), {
    recursive: true,
  });
});

/**
 * Every value a stylesheet, given by its path from the contributor's folder, writes out, as a reader looks it up.
 */
const rawValuesIn = Effect.fn('rawValuesIn')(function* (directory: string, stylesheet: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* fileSystem.readFileString(path.join(directory, stylesheet));

  return Array.map(rawStyleValues(text), ({ line, property, value }) => {
    return `${stylesheet}:${line} ${property}: ${value}`;
  });
});

/**
 * The stylesheets of the parts, by their paths from the contributor's folder.
 */
const stylesheetsOf = Effect.fn('stylesheetsOf')(function* (system: DesignSystem) {
  const path = yield* Path.Path;
  const files = yield* partFiles(system);

  return Array.filterMap(files, (file) => {
    return pipe(path.join(system.parts, file), Result.liftPredicate(String.endsWith('.css'), Function.identity));
  });
});

/**
 * Every value the stylesheets of the parts write out. The one that defines the tokens has to be among them, or it was
 * moved and is read as one of a part.
 */
const rawValuesOf = Effect.fn('rawValuesOf')(function* (system: DesignSystem) {
  const path = yield* Path.Path;
  const tokens = path.normalize(system.tokens);
  const stylesheets = yield* stylesheetsOf(system);

  assert.include(stylesheets, tokens);

  const raw = yield* Effect.forEach(
    Array.difference(stylesheets, [tokens]),
    (stylesheet) => {
      return rawValuesIn(system.directory, stylesheet);
    },
    {
      concurrency: 1,
    },
  );

  return Array.flatten(raw);
});

/**
 * Registers the checks of a contributor's design system: a shared part without stories fails, and so does a colour, a
 * size or a duration that a part's stylesheet writes out in place of a token.
 */
export const designSystemSuite = (system: DesignSystem): void => {
  layer(NodeServices.layer)('The design system', (it) => {
    it.effect('has stories for every shared part', () => {
      return Effect.gen(function* () {
        const files = yield* partFiles(system);

        assert.isNotEmpty(files);
        assert.deepStrictEqual(partsWithoutStories(files), []);
      });
    });

    it.effect('takes every colour, size and duration of a part from a token', () => {
      return Effect.gen(function* () {
        const raw = yield* rawValuesOf(system);

        assert.deepStrictEqual(raw, []);
      });
    });
  });
};
