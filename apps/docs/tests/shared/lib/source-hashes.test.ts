import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { writeFiles } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Option, Path } from 'effect';

import { changedSource, sourceHashes } from '#src/shared/lib/source-hashes.ts';

layer(NodeServices.layer)('the sources a build records', (it) => {
  it('names the first file, in path order, whose hash differs or that only one side lists, and none when they agree', () => {
    const built = 'aaa  content/a.mdx\nbbb  content/b.mdx\n';

    assert.deepStrictEqual(changedSource(built, built), Option.none());
    assert.deepStrictEqual(changedSource(built, 'aaa  content/a.mdx\nccc  content/b.mdx\n'), Option.some('content/b.mdx'));
    assert.deepStrictEqual(changedSource(built, 'aaa  content/a.mdx\nbbb  content/b.mdx\nddd  content/c.mdx\n'), Option.some('content/c.mdx'));
    assert.deepStrictEqual(changedSource(built, 'bbb  content/b.mdx\n'), Option.some('content/a.mdx'));
  });

  it.effect('hashes the content of the files below each folder by its path, so a file written again with the same text hashes alike', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const app = yield* fileSystem.makeTempDirectoryScoped();
      const content = path.join(app, 'content');

      yield* writeFiles(app, {
        'content/docs/page.mdx': '# Page',
        'examples/one.ts': 'export {};',
      });

      const first = yield* sourceHashes([content, path.join(app, 'examples'), path.join(app, 'missing')]);

      yield* fileSystem.utimes(path.join(content, 'docs', 'page.mdx'), 5000, 5000);

      const again = yield* sourceHashes([content, path.join(app, 'examples'), path.join(app, 'missing')]);

      yield* writeFiles(app, {
        'content/docs/page.mdx': '# Page, edited',
      });

      const edited = yield* sourceHashes([content, path.join(app, 'examples')]);

      assert.strictEqual(again, first);
      assert.match(first, /^[0-9a-f]{64} {2}content\/docs\/page\.mdx\n[0-9a-f]{64} {2}examples\/one\.ts\n$/u);
      assert.notStrictEqual(edited, first);
    });
  });
});
