import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runProcess, thrownText } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, pipe, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { git, hermeticGit } from '#tests/helpers/hermetic-git.ts';
import { temporaryDirectory } from '#tests/helpers/temporary-directory.ts';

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

/**
 * Sets `GIT_DIR` in the test process's own environment until the scope closes, as a git hook that runs the tests does.
 */
const parentGitDir = (gitDir: string) => {
  return Effect.acquireRelease(
    Effect.sync(() => {
      const before = globalThis.process.env.GIT_DIR;
      globalThis.process.env.GIT_DIR = gitDir;

      return before;
    }),
    (before) => {
      return Effect.sync(() => {
        globalThis.process.env.GIT_DIR = before;
      });
    },
  );
};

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

  it.effect('acts on its own folder when the test runs with `GIT_DIR` of another repository, as inside a git hook', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const other = yield* temporaryDirectory();
      yield* git(other, ['init', '--quiet']);
      const root = yield* temporaryDirectory();

      yield* parentGitDir(`${other}/.git`);
      yield* git(root, ['init', '--quiet']);
      const topLevel = yield* git(root, ['rev-parse', '--show-toplevel']);
      const realRoot = yield* fileSystem.realPath(root);

      assert.strictEqual(topLevel, realRoot);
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

      const commit = yield* git(root, ['log', '-1', '--date=format:%Y-%m-%dT%H:%M:%S%z', '--format=%an <%ae> %cn <%ce> %cd %D']);

      assert.strictEqual(commit, 'Test <test@example.com> Test <test@example.com> 2026-01-01T10:00:00+0000 HEAD -> main');
    });
  });

  it.effect('fails the test with what git wrote to standard error when it exits with an error', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      const defect = yield* git(root, ['rev-parse', 'HEAD']).pipe(
        Effect.as(''),
        Effect.catchDefect((cause) => {
          return Effect.succeed(thrownText(cause));
        }),
      );

      assert.match(defect, /^git rev-parse HEAD exited with 128 in .+: fatal: not a git repository/u);
    });
  });

  it.effect('runs the code under test with the same environment, whatever configuration its own command brings', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();
      yield* git(root, ['init', '--quiet']);

      const underTest = runProcess(
        ChildProcess.make('git', ['config', '--list', '--show-scope'], {
          cwd: root,
          env: {
            GIT_CONFIG_PARAMETERS: "'url.https://example.invalid/.insteadOf'='git@example.invalid:'",
          },
          extendEnv: true,
          forceKillAfter: PROCESS_GRACE,
          stdin: 'ignore',
        }),
      );

      const plain = yield* underTest;
      const hermetic = yield* hermeticGit(underTest);

      assert.include(plain.stdout, 'insteadof');
      assert.notInclude(hermetic.stdout, 'insteadof');
      assert.include(hermetic.stdout, 'init.defaultbranch=main');
    });
  });

  it.effect('leaves a resource the code under test acquires open in the caller’s scope', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const file = yield* hermeticGit(fileSystem.makeTempFileScoped());
      const exists = yield* fileSystem.exists(file);

      assert.isTrue(exists);
    });
  });
});
