import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { decodeProtectedPaths } from '#src/features/owner-approval/model/protected-paths.ts';

describe('the protected paths file', () => {
  it.effect('refuse an empty glob, which Effect’s Glob matches only an empty path', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        decodeProtectedPaths({
          paths: ['harness.config.ts', ''],
        }),
      );

      assert.include(failure.message, 'paths');
    });
  });

  it.effect('refuse a glob that starts with `!`, which Effect’s Glob reads as text and so protects nothing', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        decodeProtectedPaths({
          paths: ['!packages/**'],
        }),
      );

      assert.include(failure.message, 'negation');
    });
  });

  it.effect('accept ordinary globs, `**`, dotfiles and a literal path', () => {
    return Effect.gen(function* () {
      const decoded = yield* decodeProtectedPaths({
        paths: ['.claude/settings.json', 'packages/x/data/**', 'src/*.ts'],
      });

      assert.lengthOf(decoded.paths, 3);
    });
  });
});
