import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { hangingSpawner, signalledSpawner } from '@microeinhundert/test-kit/shared/lib/scripted-processes.ts';
import { forkUntilSleeping } from '@microeinhundert/test-kit/shared/lib/sleeping-fiber.ts';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Duration, Effect, Fiber, Layer, Option } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { TestClock } from 'effect/testing';

import { GitReads, outputLines } from '#src/features/git/api/git-reads.ts';
import { folderLocation } from '#src/features/git/model/git-location.ts';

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

  it.effect('fails with GitReadFailed when git runs out of time, naming the read', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({});
      const gitReads = yield* GitReads.make.pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, hangingSpawner));
      const fiber = yield* forkUntilSleeping(Effect.flip(gitReads.read(folderLocation(folder), ['status'])), Duration.seconds(5));

      yield* TestClock.adjust(Duration.seconds(5));
      const failure = yield* Fiber.join(fiber);

      assert.strictEqual(failure._tag, 'GitReadFailed');
      assert.include(failure.message, `git status in ${folder} gave no answer`);
    });
  });

  it.effect('fails with GitReadFailed when a signal ends git, rather than reading the answer as unset', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({});
      const gitReads = yield* GitReads.make.pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, signalledSpawner));

      const failure = yield* Effect.flip(gitReads.read(folderLocation(folder), ['config', '--get', 'push.default']));

      assert.strictEqual(failure._tag, 'GitReadFailed');
    });
  });
});
