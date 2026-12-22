import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess, deepStrictEqual } from '@effect/vitest/utils';
import { git } from '@microeinhundert/git/testing';
import { printedBy, writeFiles } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path } from 'effect';

import { CommentSourcesLinked } from '#src/features/comments/model/comment-failures.ts';
import { CARELESS, DOCUMENTED, runComments, stageRepository } from '#tests/helpers/careless-stage.ts';

/**
 * A stage with nothing to lay out, and a folder beside its repository that holds a careless header.
 */
const stageBesideHeader = Effect.fnUntraced(function* () {
  const path = yield* Path.Path;

  const root = yield* stageRepository({
    '.gitignore': '/Source/Local\n/Source/Ignored.h\n',
    'Shaders/Beats.ush': DOCUMENTED,
    'Source/Beats.h': DOCUMENTED,
  });

  const elsewhere = path.join(root, '../../../elsewhere');

  yield* writeFiles(elsewhere, {
    'Bars.h': CARELESS,
  });

  return {
    elsewhere,
    root,
  };
});

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Comments command on files that stand elsewhere', (it) => {
  it.effect.each([
    {
      link: 'Source/Linked',
      target: '',
    },
    {
      link: 'Source/Linked.h',
      target: 'Bars.h',
    },
  ])('fails on the link $link out of Source/, whatever it is asked for, and writes nothing through it', ({ link, target }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { elsewhere, root } = yield* stageBesideHeader();
      yield* fileSystem.symlink(path.join(elsewhere, target), path.join(root, link));

      const whole = yield* runComments(root, []);
      const fixed = yield* runComments(root, ['--fix', 'Source']);
      const named = yield* runComments(root, ['--fix', link]);

      const refusals = yield* Effect.forEach(
        [whole, fixed, named],
        (answer) => {
          return Effect.flip(Effect.fromResult(answer));
        },
        {
          concurrency: 1,
        },
      );

      const refusal = CommentSourcesLinked.make({
        links: [link],
        message: `comments: links, which are neither read nor written through: ${link}. Take them out of Source/ and Shaders/, and name a file where it stands.`,
      });

      const text = yield* fileSystem.readFileString(path.join(elsewhere, 'Bars.h'));

      deepStrictEqual(refusals, [refusal, refusal, refusal]);
      assert.strictEqual(text, CARELESS);
    });
  });

  it.effect.each([
    {
      link: 'Source/Local',
      target: '',
    },
    {
      link: 'Source/Ignored.h',
      target: 'Bars.h',
    },
  ])('leaves out the link $link, which git ignores', ({ link, target }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { elsewhere, root } = yield* stageBesideHeader();
      yield* fileSystem.symlink(path.join(elsewhere, target), path.join(root, link));

      const { logLines, value: fixed } = yield* printedBy(runComments(root, ['--fix', 'Source']));

      const text = yield* fileSystem.readFileString(path.join(elsewhere, 'Bars.h'));

      assertSuccess(fixed, undefined);
      assert.deepStrictEqual(logLines, ['comments: nothing wrong in 1 file']);
      assert.strictEqual(text, CARELESS);
    });
  });

  it.effect('leaves out a repository in a folder that git ignores', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { root } = yield* stageBesideHeader();
      const clone = path.join(root, 'Source/Local');

      yield* writeFiles(clone, {
        'Bars.h': CARELESS,
      });
      yield* git(clone, ['init', '--quiet']);
      yield* git(clone, ['add', '--all']);
      yield* git(clone, ['commit', '--quiet', '--message', 'Start']);

      const { logLines, value: fixed } = yield* printedBy(runComments(root, ['--fix', 'Source', 'Source/Local/Bars.h']));

      const text = yield* fileSystem.readFileString(path.join(clone, 'Bars.h'));

      assertSuccess(fixed, undefined);
      assert.deepStrictEqual(logLines, ['comments: nothing wrong in 1 file']);
      assert.strictEqual(text, CARELESS);
    });
  });

  it.effect('writes no file that git ignores under a name in another case, there or not', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { root } = yield* stageBesideHeader();

      yield* writeFiles(root, {
        'Source/Ignored.h': CARELESS,
      });

      yield* runComments(root, ['--fix', 'Source/IGNORED.h']);

      const text = yield* fileSystem.readFileString(path.join(root, 'Source/Ignored.h'));

      assert.strictEqual(text, CARELESS);
    });
  });
});
