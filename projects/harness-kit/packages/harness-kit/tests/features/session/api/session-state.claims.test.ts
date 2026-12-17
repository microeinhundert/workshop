import { assert, layer } from '@effect/vitest';
import { temporaryDirectory, withEnvironment } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Number, Predicate, Ref } from 'effect';

import { SessionIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A call of the first session from the given folder.
 */
const callIn = (cwd: string) => {
  return {
    cwd,
    sessionId: SessionIdSchema.make('session-1'),
  };
};

/**
 * A temporary git working copy on `main`; its root.
 */
const repository = temporaryDirectory({
  '.git/HEAD': 'ref: refs/heads/main\n',
});

/**
 * The permission bits of a mode.
 */
const permissions = (mode: number) => {
  return mode % 0o1000;
};

/**
 * How many callers run at once in the cases that claim one entry.
 */
const CALLERS = 8;

layer(SESSION_STATE_LAYER)('SessionState claims, names and listings', (it) => {
  it.effect('once answers true to exactly one of the callers that claim an entry at the same time, and false from then on', () => {
    return Effect.gen(function* () {
      const root = yield* repository;
      const sessionState = yield* SessionState;
      const call = callIn(root);

      const answers = yield* Effect.forEach(
        Array.range(1, CALLERS),
        () => {
          return sessionState.once(call, 'refused/set');
        },
        {
          concurrency: 'unbounded',
        },
      );

      const later = yield* sessionState.once(call, 'refused/set');
      const other = yield* sessionState.once(call, 'refused/other');

      assert.strictEqual(Array.filter(answers, Predicate.isTruthy).length, 1);
      assert.deepStrictEqual([later, other], [false, true]);
    }).pipe(withEnvironment({}));
  });

  it.effect('claim answers true to exactly one caller for an entry of a git dir, which every session then finds claimed', () => {
    return Effect.gen(function* () {
      const root = yield* repository;
      const fileSystem = yield* FileSystem.FileSystem;
      const sessionState = yield* SessionState;
      const gitDir = `${root}/.git`;

      const before = yield* sessionState.isClaimed(gitDir, 'session-start-checked/lint');

      const answers = yield* Effect.forEach(
        Array.range(1, CALLERS),
        () => {
          return sessionState.claim(gitDir, 'session-start-checked/lint');
        },
        {
          concurrency: 'unbounded',
        },
      );

      const after = yield* sessionState.isClaimed(gitDir, 'session-start-checked/lint');
      const other = yield* sessionState.isClaimed(gitDir, 'session-start-checked/tests');
      const base = yield* fileSystem.stat(`${gitDir}/harness-kit`);
      const folder = yield* fileSystem.stat(`${gitDir}/harness-kit/session-start-checked`);

      assert.strictEqual(Array.filter(answers, Predicate.isTruthy).length, 1);
      assert.deepStrictEqual([before, after, other], [false, true, false]);
      assert.deepStrictEqual([permissions(base.mode), permissions(folder.mode)], [0o700, 0o700]);
    }).pipe(withEnvironment({}));
  });

  it.effect.each<{
    readonly operation: 'claim' | 'isClaimed';
  }>([
    {
      operation: 'claim',
    },
    {
      operation: 'isClaimed',
    },
  ])('$operation refuses a kit folder that is a planted symlink, and creates nothing through it', ({ operation }) => {
    return Effect.gen(function* () {
      const root = yield* repository;
      const elsewhere = yield* temporaryDirectory();
      const fileSystem = yield* FileSystem.FileSystem;
      const sessionState = yield* SessionState;

      yield* fileSystem.symlink(elsewhere, `${root}/.git/harness-kit`);

      const failure = yield* Effect.flip(sessionState[operation](`${root}/.git`, 'session-start-checked/lint'));
      const planted = yield* fileSystem.readDirectory(elsewhere);

      assert.strictEqual(failure._tag, 'StateEntryRefused');
      assert.deepStrictEqual(planted, []);
    }).pipe(withEnvironment({}));
  });

  it.effect('keyed names the entry of a text by its folder and 16 hexadecimal digits, the same for the same text', () => {
    return Effect.gen(function* () {
      const sessionState = yield* SessionState;

      const first = yield* sessionState.keyed('writes', '/work/a file.ts');
      const again = yield* sessionState.keyed('writes', '/work/a file.ts');
      const other = yield* sessionState.keyed('writes', '/work/b.ts');

      assert.match(first, /^writes\/[0-9a-f]{16}$/u);
      assert.strictEqual(again, first);
      assert.notStrictEqual(other, first);
    });
  });

  it.effect('lists a folder of a thousand entries, checking the folders above them once for the whole listing', () => {
    return Effect.gen(function* () {
      const root = yield* repository;
      const fileSystem = yield* FileSystem.FileSystem;
      const call = callIn(root);
      const session = `${root}/.git/harness-kit/session-1`;
      const looks = yield* Ref.make(0);

      const counting = FileSystem.make({
        ...fileSystem,
        lstat: (path) => {
          return Effect.andThen(Ref.update(looks, path === session ? Number.increment : Number.sum(0)), fileSystem.lstat(path));
        },
      });

      const sessionState = yield* SessionState.make.pipe(Effect.provideService(FileSystem.FileSystem, counting));

      yield* Effect.forEach(
        Array.range(1, 1000),
        (index) => {
          return sessionState.write(call, `writes/${index}`, `file ${index}`);
        },
        {
          concurrency: 16,
          discard: true,
        },
      );
      yield* Ref.set(looks, 0);

      const listed = yield* sessionState.list(call, 'writes');
      const counted = yield* Ref.get(looks);

      assert.strictEqual(listed.length, 1000);
      assert.include(listed, 'file 1000');
      assert.strictEqual(counted, 1);
    }).pipe(withEnvironment({}));
  });
});
