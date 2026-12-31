import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { contrastRatio } from '@microeinhundert/site-look/contrast';
import { Array, Effect, FileSystem, HashMap, Option, pipe, String, Tuple } from 'effect';

/**
 * A colour of the tokens: its name, and what it is in light and in dark.
 */
const COLOR = /--color-(?<name>[\w-]+): light-dark\((?<light>#\w+), (?<dark>#\w+)\);/gu;

/**
 * The colours by their name.
 */
const colors = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const stylesheet = yield* fileSystem.readFileString('src/shared/ui/tokens.css');

  return pipe(
    stylesheet,
    String.matchAll(COLOR),
    Array.fromIterable,
    Array.map(({ groups: { dark = '', light = '', name = '' } = {} }) => {
      return Tuple.make(name, Tuple.make(light, dark));
    }),
    HashMap.fromIterable,
  );
});

layer(NodeServices.layer)('The colours', (it) => {
  it.effect.each([
    { least: 4.5, name: 'ink', what: 'words' },
    { least: 4.5, name: 'ink-quiet', what: 'words' },
    { least: 3, name: 'focus', what: 'an outline that has to be seen' },
  ])('$name has the contrast that $what need on the ground, in light and dark', ({ least, name }) => {
    return Effect.gen(function* () {
      const found = yield* colors;
      const grounds = Option.getOrThrow(HashMap.get(found, 'ground'));
      const shades = Option.getOrThrow(HashMap.get(found, name));

      const low = Array.filter(Array.zip(shades, grounds), ([shade, ground]) => {
        return contrastRatio(shade, ground) < least;
      });

      assert.deepStrictEqual(low, []);
    });
  });
});
