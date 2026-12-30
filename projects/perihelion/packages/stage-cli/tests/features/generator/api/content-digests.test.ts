import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, HashMap, Layer, Option, Path, pipe, String } from 'effect';
import { CliError } from 'effect/cli';
import { Digest } from 'effect/crypto';

import { savedDigests } from '#src/features/generator/api/content-digests.ts';
import { ContentUnreadable } from '#src/features/generator/model/content-failures.ts';

/**
 * The SHA-256 of the text `map`.
 */
const MAP_DIGEST = '60be9861750facbfad8758254a2f76c0cfe78d54459a3bc187d49b1401fcd8e8';

/**
 * The paths a digest map holds, sorted.
 */
const pathsOf = (digests: HashMap.HashMap<string, string>) => {
  return pipe(HashMap.keys(digests), Array.fromIterable, Array.sort(String.Order));
};

layer(Layer.mergeAll(NodeServices.layer, Digest.layerWebCrypto))('Content digests', (it) => {
  it.effect('savedDigests digests the files the list names, by their paths below Content/, and no other file there', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'Content/.DS_Store': 'finder',
        'Content/Generated/Maps/Stage.umap': 'map',
        'Content/Generated/Meshes/SM_Truss.uasset': 'truss',
        'Content/Generated/Textures/T_Old.uasset': 'an earlier run left it',
        'Saved/Generated.txt': 'Generated/Maps/Stage.umap\nGenerated/Meshes/SM_Truss.uasset\n',
      });

      const digests = yield* savedDigests(path.join(root, 'Content'), path.join(root, 'Saved/Generated.txt'));

      assert.deepStrictEqual(pathsOf(digests), ['Generated/Maps/Stage.umap', 'Generated/Meshes/SM_Truss.uasset']);
      assert.deepStrictEqual(HashMap.get(digests, 'Generated/Maps/Stage.umap'), Option.some(MAP_DIGEST));
    });
  });

  it.effect('savedDigests digests nothing where the list is empty, as a run that saved nothing leaves it', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'Content/Generated/Maps/Stage.umap': 'map',
        'Saved/Generated.txt': '',
      });

      const digests = yield* savedDigests(path.join(root, 'Content'), path.join(root, 'Saved/Generated.txt'));

      assert.isTrue(HashMap.isEmpty(digests));
    });
  });

  it.effect('savedDigests fails with ContentUnreadable, naming the list and the cause, where the run wrote no list', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* temporaryDirectory();
      const list = path.join(root, 'Saved/Generated.txt');
      const failure = yield* Effect.flip(savedDigests(path.join(root, 'Content'), list));

      assert.instanceOf(failure, ContentUnreadable);
      assert.match(failure.message, new RegExp(`^The Generator's list of the files it saved, ${RegExp.escape(list)}, could not be read: NotFound: `, 'u'));
      assert.strictEqual(failure[CliError.userMessage], failure.message);
    });
  });

  it.effect('savedDigests fails with ContentUnreadable, naming the folder and the cause, where a file the list names is not there', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'Saved/Generated.txt': 'Generated/Maps/Stage.umap\n',
      });

      const content = path.join(root, 'Content');
      const failure = yield* Effect.flip(savedDigests(content, path.join(root, 'Saved/Generated.txt')));

      assert.instanceOf(failure, ContentUnreadable);
      assert.match(failure.message, new RegExp(`^The content in ${RegExp.escape(content)} could not be read: NotFound: .*Generated/Maps/Stage\\.umap`, 'u'));
    });
  });
});
