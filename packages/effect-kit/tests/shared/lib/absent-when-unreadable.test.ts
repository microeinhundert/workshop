import { assert, it } from '@effect/vitest';
import { Effect, Exit, Option, PlatformError } from 'effect';

import { absentWhenMissing, absentWhenUnreadable, existsWhenReadable } from '#src/shared/lib/absent-when-unreadable.ts';

/**
 * A file system failure of the given kind.
 */
const failure = (_tag: 'BadResource' | 'NotFound' | 'PermissionDenied') => {
  return PlatformError.systemError({
    _tag,
    method: 'readFileString',
    module: 'FileSystem',
  });
};

it.effect('a read that succeeds is some', () => {
  return Effect.gen(function* () {
    const read = yield* absentWhenUnreadable(Effect.succeed('text'));

    assert.deepStrictEqual(read, Option.some('text'));
  });
});

it.effect('a missing path is none', () => {
  return Effect.gen(function* () {
    const read = yield* Effect.fail(failure('NotFound')).pipe(absentWhenUnreadable);

    assert.deepStrictEqual(read, Option.none());
  });
});

it.effect('an unreadable path is none', () => {
  return Effect.gen(function* () {
    const read = yield* Effect.fail(failure('PermissionDenied')).pipe(absentWhenUnreadable);

    assert.deepStrictEqual(read, Option.none());
  });
});

it.effect('a path that is not the kind of entry the call reads (a file read as a folder, a folder as a file, a link loop) is none', () => {
  return Effect.gen(function* () {
    const read = yield* Effect.fail(failure('BadResource')).pipe(absentWhenUnreadable);

    assert.deepStrictEqual(read, Option.none());
  });
});

it.effect('any other failure is a defect, not an absent path', () => {
  return Effect.gen(function* () {
    const exit = yield* Effect.fail(
      PlatformError.badArgument({
        method: 'readFileString',
        module: 'FileSystem',
      }),
    ).pipe(absentWhenUnreadable, Effect.exit);

    assert.isTrue(Exit.hasDies(exit));
  });
});

it.effect('a missing path is none to the read that takes only that for absent', () => {
  return Effect.gen(function* () {
    const read = yield* Effect.fail(failure('NotFound')).pipe(absentWhenMissing);

    assert.deepStrictEqual(read, Option.none());
  });
});

it.effect.each<{
  readonly reason: Parameters<typeof failure>[0];
}>([
  {
    reason: 'PermissionDenied',
  },
  {
    reason: 'BadResource',
  },
])('a read that fails with $reason stays a failure to the read that takes only a missing path for absent', ({ reason }) => {
  return Effect.gen(function* () {
    const unread = yield* Effect.fail(failure(reason)).pipe(absentWhenMissing, Effect.flip);

    assert.strictEqual(unread.reason._tag, reason);
  });
});

it.effect('an existence check answers as it is', () => {
  return Effect.gen(function* () {
    const found = yield* existsWhenReadable(Effect.succeed(true));

    assert.isTrue(found);
  });
});

it.effect('an existence check on a path that cannot be looked at answers false, as `test -e` does', () => {
  return Effect.gen(function* () {
    const found = yield* Effect.fail(failure('PermissionDenied')).pipe(existsWhenReadable);

    assert.isFalse(found);
  });
});

it.effect('an existence check on a path that is not the kind of entry looked for (a link that loops) answers false', () => {
  return Effect.gen(function* () {
    const found = yield* Effect.fail(failure('BadResource')).pipe(existsWhenReadable);

    assert.isFalse(found);
  });
});

it.effect('an existence check that fails for any other reason is a defect, not a missing path', () => {
  return Effect.gen(function* () {
    const exit = yield* Effect.fail(
      PlatformError.badArgument({
        method: 'exists',
        module: 'FileSystem',
      }),
    ).pipe(existsWhenReadable, Effect.exit);

    assert.isTrue(Exit.hasDies(exit));
  });
});
