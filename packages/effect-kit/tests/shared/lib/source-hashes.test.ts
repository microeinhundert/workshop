import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Layer, Option, Path } from 'effect';
import { Digest } from 'effect/crypto';

import { changedSource, hashSources } from '#src/shared/lib/source-hashes.ts';

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))('the sources a build records', (it) => {
  it('names the first file, in path order, whose hash differs or that only one side lists, and none when they agree', () => {
    const built = 'aaa  content/a.mdx\nbbb  content/b.mdx\n';

    assert.deepStrictEqual(changedSource(built, built), Option.none());
    assert.deepStrictEqual(changedSource(built, 'aaa  content/a.mdx\nccc  content/b.mdx\n'), Option.some('content/b.mdx'));
    assert.deepStrictEqual(changedSource(built, 'aaa  content/a.mdx\nbbb  content/b.mdx\nddd  content/c.mdx\n'), Option.some('content/c.mdx'));
    assert.deepStrictEqual(changedSource(built, 'bbb  content/b.mdx\n'), Option.some('content/a.mdx'));
  });

  it('keeps spaces in the first changed path when several files differ', () => {
    assert.deepStrictEqual(changedSource('aaa  content/a  z.mdx\n', 'bbb  content/b.mdx\n'), Option.some('content/a  z.mdx'));
  });

  it.effect('hashes the content of the files below each folder by its path, so a file written again with the same text hashes alike', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const app = yield* fileSystem.makeTempDirectoryScoped();
      const page = path.join(app, 'content', 'docs', 'page.mdx');

      const inputs = [
        {
          root: app,
          source: 'one.ts',
        },
        {
          root: app,
          source: 'content',
        },
      ];

      yield* fileSystem.makeDirectory(path.dirname(page), {
        recursive: true,
      });
      yield* fileSystem.writeFileString(page, '# Page');
      yield* fileSystem.writeFileString(path.join(app, 'one.ts'), 'export {};');

      const first = yield* hashSources(inputs);

      yield* fileSystem.utimes(page, 5000, 5000);

      const again = yield* hashSources(inputs);

      yield* fileSystem.writeFileString(page, '# Page, edited');

      const edited = yield* hashSources(inputs);

      assert.strictEqual(again, first);
      assert.match(first, /^[0-9a-f]{64} {2}content\/docs\/page\.mdx\n[0-9a-f]{64} {2}one\.ts\n$/u);
      assert.deepStrictEqual(changedSource(first, edited), Option.some('content/docs/page.mdx'));
    });
  });

  it.effect('leaves the files of a node_modules folder below a source out, where a tool keeps its cache', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const app = yield* fileSystem.makeTempDirectoryScoped();
      const cached = path.join(app, 'src', 'node_modules', '.cache', 'tool', 'compiled');

      yield* fileSystem.makeDirectory(path.dirname(cached), {
        recursive: true,
      });
      yield* fileSystem.writeFileString(path.join(app, 'src', 'one.ts'), 'export {};');
      yield* fileSystem.writeFileString(cached, 'compiled');

      const hashes = yield* hashSources([
        {
          root: app,
          source: 'src',
        },
      ]);

      assert.match(hashes, /^[0-9a-f]{64} {2}src\/one\.ts\n$/u);
    });
  });
});
