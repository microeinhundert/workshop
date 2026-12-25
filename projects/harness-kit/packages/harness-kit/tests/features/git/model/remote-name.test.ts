import { assert, describe, it } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { handOffRule } from '#tests/helpers/hand-off-checks.ts';

/**
 * The Policies that take a remote they print in a push.
 */
const POLICIES = ['pull-request', 'work-saved'];

/**
 * Every Policy of {@link POLICIES} with each of the given remotes.
 */
const eachWith = (remotes: readonly string[]) => {
  return Array.cartesianWith(POLICIES, remotes, (name, remote) => {
    return {
      name,
      remote,
    };
  });
};

describe('the remote a configuration names', () => {
  it.effect.each(eachWith(['--mirror', '-f', '', 'a\nb', 'origin\u202E']))('$name refuses "$remote", naming the option', ({ name, remote }) => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        handOffRule(name, {
          remote,
        }),
      );

      assert.include(failure.message, '["remote"]');
    });
  });

  it.effect.each(eachWith(['origin', '../my backup.git', 'https://forge.example/team/app.git', 'team/up-stream']))('$name takes "$remote"', ({ name, remote }) => {
    return Effect.gen(function* () {
      const rule = yield* handOffRule(name, {
        remote,
      });

      assert.isFunction(rule.run);
    });
  });
});
