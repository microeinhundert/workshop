import { assert, layer } from '@effect/vitest';
import { Array, Effect, Option, Struct } from 'effect';

import { decide, denial, type MainCheckoutOptions, question, repositoryWithTwoWorktrees } from '#tests/helpers/main-checkout-world.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The options that refuse what the Policy cannot judge.
 */
const REFUSE: MainCheckoutOptions = {
  unknown: 'refuse',
};

layer(SESSION_STATE_LAYER)('MAIN_CHECKOUT_COMMANDS_CONSTRUCTOR with unknown set to refuse', (it) => {
  it.effect('refuses, with unknown set to refuse, a command whose folder a variable, a substitution or cd - names, naming an absolute folder as the fix', () => {
    return Effect.gen(function* () {
      const { worktree } = yield* repositoryWithTwoWorktrees();

      const variable = yield* decide(worktree, 'cd "$SOMEWHERE" && npm install', REFUSE);
      const substituted = yield* decide(worktree, 'git -C "$(pick)" log', REFUSE);
      const back = yield* decide(worktree, 'cd - && ls', REFUSE);

      assert.include(Option.getOrThrow(denial(variable)).reason, '`npm install` runs in a folder a variable');
      assert.strictEqual(Option.getOrThrow(denial(variable)).fix, `write the folder as an absolute path, such as cd ${worktree} && npm install (after a script the line sources, write that cd after it)`);
      assert.include(Option.getOrThrow(denial(substituted)).reason, 'git -C');
      assert.strictEqual(back._tag, 'Deny');
    });
  });

  it.effect('refuses, with unknown set to refuse, a line that ends in a folder it cannot follow and a line the parser reads only in part', () => {
    return Effect.gen(function* () {
      const { worktree } = yield* repositoryWithTwoWorktrees();

      const ending = yield* decide(worktree, 'ls && cd "$(pick)"', REFUSE);
      const partial = yield* decide(worktree, 'echo "unclosed', REFUSE);

      assert.include(Option.getOrThrow(denial(ending)).reason, 'leaves the shell in a folder');
      assert.strictEqual(Option.getOrThrow(denial(ending)).fix, `write the folder as an absolute path, or end the line with cd ${worktree}`);
      assert.include(Option.getOrThrow(denial(partial)).fix, 'bash <file>');
    });
  });

  it.effect('allows, with unknown set to refuse, what it can judge: a remote command, a folder written out, a line that ends where it can follow', () => {
    return Effect.gen(function* () {
      const { worktree } = yield* repositoryWithTwoWorktrees();

      const remote = yield* decide(worktree, 'ssh host "cd /srv && ls"', REFUSE);
      const literal = yield* decide(worktree, `cd ${worktree}/projects && npm install`, REFUSE);
      const recovered = yield* decide(worktree, `cd "$SOMEWHERE" && cd ${worktree} && ls`, REFUSE);
      const known = yield* decide(worktree, `git -C ${worktree} log`, REFUSE);

      assert.deepStrictEqual(Array.map([remote, literal, recovered, known], Struct.get('_tag')), ['Allow', 'Allow', 'Allow', 'Allow']);
    });
  });

  it.effect('asks, with unknown set to refuse and decision to ask, carrying the fix in the question', () => {
    return Effect.gen(function* () {
      const { worktree } = yield* repositoryWithTwoWorktrees();

      const decision = yield* decide(worktree, 'cd "$SOMEWHERE" && ls', {
        decision: 'ask',
        unknown: 'refuse',
      });

      assert.include(Option.getOrThrow(question(decision)).reason, `Instead: write the folder as an absolute path, such as cd ${worktree} && ls`);
    });
  });
});
