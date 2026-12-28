import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { git } from '@microeinhundert/git/testing';
import { printedText, temporaryDirectory } from '@microeinhundert/test-kit';
import { BROWSER_CASE_TIMEOUT } from '@microeinhundert/test-kit/browsers';
import { Array, Duration, Effect, FileSystem, Path, pipe, Schedule, String } from 'effect';
import { TestClock, TestConsole } from 'effect/testing';

import { reviewChange } from '#src/app/cli/review.ts';
import { FIXTURE_REPOSITORY } from '#tests/helpers/fixture-storybook.ts';

/**
 * The configuration of the one Storybook of the repository.
 */
const HOST_MAIN = unindent`
  import { defineHostMain } from '@microeinhundert/storybook/main';

  export default await defineHostMain(\`\${import.meta.dirname}/../../..\`, import.meta.dirname);
`;

/**
 * A repository of its own with the contributors of the fixtures and one Storybook that shows them, committed.
 */
const repository = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const root = yield* temporaryDirectory({
    '.gitignore': 'node_modules\nstorybook.lock\n',
    'apps/host/.storybook/main.ts': HOST_MAIN,
  });

  yield* fileSystem.copy(FIXTURE_REPOSITORY, root);
  yield* fileSystem.copy(path.join(FIXTURE_REPOSITORY, '..', 'host', '.storybook', 'preview.ts'), path.join(root, 'apps/host/.storybook/preview.ts'));
  yield* fileSystem.symlink(path.resolve(import.meta.dirname, '../../../../../node_modules'), path.join(root, 'node_modules'));
  yield* git(root, ['init', '--quiet']);
  yield* git(root, ['add', '--all']);
  yield* git(root, ['commit', '--quiet', '--message', 'Start']);

  return root;
});

/**
 * Changes files of a repository, new ones included, without a word to git.
 */
const change = Effect.fn('change')(function* (root: string, files: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* Effect.forEach(
    files,
    (file) => {
      const place = path.join(root, file);

      return Effect.andThen(
        fileSystem.makeDirectory(path.dirname(place), {
          recursive: true,
        }),
        fileSystem.writeFileString(place, '\n', {
          flag: 'a',
        }),
      );
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * What the review of a repository's changes says, until it says where it is or ends.
 */
const saidBy = Effect.fn('saidBy')(function* (root: string) {
  const path = yield* Path.Path;

  const said = TestConsole.logLines.pipe(
    Effect.repeat({
      schedule: Schedule.spaced(Duration.millis(50)),
      until: (lines) => {
        return Array.some(lines, (line) => {
          return pipe(printedText([line]), String.startsWith('Stories to review'));
        });
      },
    }),
  );

  const review = reviewChange({
    host: path.join(root, 'apps/host'),
    root,
    since: 'main',
  }).pipe(Effect.andThen(TestConsole.logLines));

  return yield* Effect.raceFirst(review, said);
}, TestClock.withLive);

layer(NodeServices.layer, {
  buildPerTest: true,
})('reviewChange', (it) => {
  it.effect(
    'shows the stories of what a branch changed, committed or not, and names what no story shows',
    () => {
      return Effect.gen(function* () {
        const root = yield* repository;

        yield* git(root, ['switch', '--quiet', '--create', 'topic']);
        yield* change(root, ['packages/plain/src/note.tsx']);
        yield* git(root, ['commit', '--quiet', '--all', '--message', 'Committed']);
        yield* change(root, ['packages/plain/src/unused.css', 'apps/host/src/window.ts']);
        const [unused, window, address] = yield* saidBy(root);

        assert.deepStrictEqual([unused, window], ['No story shows packages/plain/src/unused.css.', 'No story shows apps/host.']);
        assert.match(printedText([address]), /^Stories to review: 2, at http:\/\/127\.0\.0\.1:\d+\/\?path=\/review\/\n/u);
      });
    },
    BROWSER_CASE_TIMEOUT,
  );

  it.effect(
    'starts nothing where no story shows what changed',
    () => {
      return Effect.gen(function* () {
        const root = yield* repository;

        yield* change(root, ['packages/plain/README.md']);
        const said = yield* saidBy(root);

        assert.deepStrictEqual(said, ['No story shows what changed since main, so there is nothing to review.']);
      });
    },
    BROWSER_CASE_TIMEOUT,
  );

  it.effect.each([
    {
      says: 'This branch has no commit in common with apart.',
      since: 'apart',
    },
    {
      says: 'This working copy knows no commit elsewhere. Fetch it, or name another one with --since.',
      since: 'elsewhere',
    },
  ])('says so where there is nothing to compare with $since', ({ says, since }) => {
    return Effect.gen(function* () {
      const root = yield* repository;

      yield* git(root, ['switch', '--quiet', '--orphan', 'apart']);
      yield* git(root, ['commit', '--quiet', '--allow-empty', '--message', 'Apart']);
      yield* git(root, ['switch', '--quiet', 'main']);

      const failure = yield* Effect.flip(
        reviewChange({
          host: root,
          root,
          since,
        }),
      );

      assert.strictEqual(failure.message, says);
    });
  });
});
