import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Effect, Layer, Option } from 'effect';

import { GitReads, outputLines } from '#src/features/git/api/git-reads.ts';
import { folderLocation } from '#src/features/git/lib/command-start.ts';

/**
 * A repository's minimal files, which git reads as a repository with `HEAD` on `develop`.
 */
const REPOSITORY = {
  '.git/config': '[core]\n\trepositoryformatversion = 0\n[push]\n\tdefault = upstream\n',
  '.git/HEAD': 'ref: refs/heads/develop\n',
  '.git/objects/.keep': '',
  '.git/refs/heads/.keep': '',
};

layer(GitReads.layerNoDeps.pipe(Layer.provideMerge(NodeServices.layer)))('GitReads', (it) => {
  it.effect('runs git where a location points it, from its folder or its git dir, and gives its output', () => {
    return Effect.gen(function* () {
      const gitReads = yield* GitReads;
      const root = yield* temporaryDirectory(REPOSITORY);
      const elsewhere = yield* temporaryDirectory({});

      const branch = yield* gitReads.read(folderLocation(root), ['symbolic-ref', '--quiet', '--short', 'HEAD']);

      const setting = yield* gitReads.read(
        {
          folder: elsewhere,
          gitDir: Option.some(`${root}/.git`),
          workTree: Option.some(root),
        },
        ['config', '--get', 'push.default'],
      );

      assert.deepStrictEqual([branch, setting], [Option.some('develop'), Option.some('upstream')]);
    });
  });

  it.effect('gives none when git fails and when the folder does not exist', () => {
    return Effect.gen(function* () {
      const gitReads = yield* GitReads;
      const outside = yield* temporaryDirectory({});

      const unset = yield* gitReads.read(folderLocation(outside), ['config', '--get', 'push.default']);
      const missing = yield* gitReads.read(folderLocation(`${outside}/missing`), ['status']);

      assert.deepStrictEqual([unset, missing], [Option.none(), Option.none()]);
    });
  });

  it.effect('splits output into its non-empty lines', () => {
    return Effect.sync(() => {
      assert.deepStrictEqual([outputLines('a\n\nb'), outputLines('')], [['a', 'b'], []]);
    });
  });
});
