import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { contrastRatio } from '@microeinhundert/site-look/contrast';
import { Array, Effect, FileSystem, HashMap, Option, Path, pipe, String, Tuple } from 'effect';
import { Url } from 'effect/http';

/**
 * A colour of the tokens: its name, and what it is in light and in dark.
 */
const COLOR = /--color-(?<name>[\w-]+): light-dark\((?<light>#\w{6}), (?<dark>#\w{6})\);/gu;

/**
 * The colours by their name, those shared with the map and the page's own.
 */
const colors = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const url = yield* Effect.fromResult(Url.fromString(import.meta.resolve('@microeinhundert/flow-map/tokens.css')));
  const shared = yield* path.fromFileUrl(url);

  const stylesheets = yield* Effect.forEach(
    [shared, 'src/shared/ui/tokens.css'],
    (file) => {
      return fileSystem.readFileString(file);
    },
    {
      concurrency: 2,
    },
  );

  return pipe(
    Array.join(stylesheets, ''),
    String.matchAll(COLOR),
    Array.fromIterable,
    Array.map(({ groups: { dark = '', light = '', name = '' } = {} }) => {
      return Tuple.make(name, Tuple.make(light, dark));
    }),
    HashMap.fromIterable,
  );
});

layer(NodeServices.layer)('The edge of a control', (it) => {
  it.effect.each([{ name: 'ground' }, { name: 'ground-tinted' }, { name: 'surface' }, { name: 'card' }])('can be told from $name, in light and dark', ({ name }) => {
    return Effect.gen(function* () {
      const found = yield* colors;
      const edges = Option.getOrThrow(HashMap.get(found, 'control'));
      const grounds = Option.getOrThrow(HashMap.get(found, name));

      const low = Array.filter(Array.zip(edges, grounds), ([edge, ground]) => {
        return contrastRatio(edge, ground) < 3;
      });

      assert.deepStrictEqual(low, []);
    });
  });
});
