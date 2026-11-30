import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, pipe, String } from 'effect';

import { git } from '#src/shared/lib/hermetic-git.ts';
import { temporaryDirectory } from '#src/shared/lib/temporary-files.ts';

/**
 * A git alias that writes the global configuration and then reads back the file it wrote to, in one run of git.
 */
const WRITE_GLOBAL = 'alias.write-global=!git config --global user.name Someone && git config --global --show-origin --get user.name';

/**
 * The scopes of the configuration git read in a repository, by `git config --list --show-scope`.
 */
const scopesIn = Effect.fnUntraced(function* (root: string) {
  const listed = yield* git(root, ['config', '--list', '--show-scope']);

  return pipe(
    String.split(listed, '\n'),
    Array.map((line) => {
      return Array.headNonEmpty(String.split(line, '\t'));
    }),
    Array.dedupe,
  );
});

layer(NodeServices.layer)('Hermetic git', (it) => {
  it.effect('reads no configuration of the machine, only its own and the repository’s', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();
      yield* git(root, ['init', '--quiet']);

      const scopes = yield* scopesIn(root);

      assert.sameMembers(scopes, ['command', 'local']);
    });
  });

  it.effect('writes the global configuration to a temporary file of its own, never to /dev/null', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const root = yield* temporaryDirectory();
      yield* git(root, ['init', '--quiet']);

      const written = yield* git(root, ['-c', WRITE_GLOBAL, 'write-global']);
      const devNull = yield* fileSystem.stat('/dev/null');
      const scopes = yield* scopesIn(root);

      assert.match(written, /^file:.+\tSomeone$/u);
      assert.notInclude(written, '/dev/null');
      assert.strictEqual(devNull.type, 'CharacterDevice');
      assert.notInclude(scopes, 'global');
    });
  });

  it.effect('commits as a fixed author on a `main` branch, at the date given in the environment', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();
      yield* git(root, ['init', '--quiet']);

      yield* git(root, ['commit', '--quiet', '--allow-empty', '-m', 'first'], {
        GIT_AUTHOR_DATE: '2026-01-01T10:00:00Z',
        GIT_COMMITTER_DATE: '2026-01-01T10:00:00Z',
      });

      const commit = yield* git(root, ['log', '-1', '--format=%an <%ae> %cn <%ce> %cI %D']);

      assert.strictEqual(commit, 'Test <test@example.com> Test <test@example.com> 2026-01-01T10:00:00+00:00 HEAD -> main');
    });
  });

  it.effect('fails the test with what git wrote to standard error when it exits with an error', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      const defect = yield* git(root, ['rev-parse', 'HEAD']).pipe(
        Effect.as(''),
        Effect.catchDefect((cause) => {
          return Effect.succeed(globalThis.String(cause));
        }),
      );

      assert.match(defect, /^git rev-parse HEAD exited with 128 in .+: fatal: not a git repository/u);
    });
  });
});
