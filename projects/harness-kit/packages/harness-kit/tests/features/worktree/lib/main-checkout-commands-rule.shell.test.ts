import { assert, layer } from '@effect/vitest';
import { Array, Effect, Option, pipe, Struct } from 'effect';

import { decide, denial, type MainCheckoutOptions, repositoryWithTwoWorktrees } from '#tests/helpers/main-checkout-world.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The options that refuse what the Policy cannot judge.
 */
const REFUSE: MainCheckoutOptions = {
  unknown: 'refuse',
};

layer(SESSION_STATE_LAYER)('MAIN_CHECKOUT_COMMANDS_CONSTRUCTOR and the shell a line runs in', (it) => {
  it.effect('refuses a move into the main checkout behind eval, command or builtin, which run in the current shell', () => {
    return Effect.gen(function* () {
      const { main, worktree } = yield* repositoryWithTwoWorktrees();

      const decisions = yield* Effect.forEach(
        [`eval 'cd ${main}'`, `eval cd ${main}`, `command cd ${main}`, `builtin cd ${main}`],
        (line) => {
          return decide(worktree, line);
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(
        Array.map(decisions, (decision) => {
          return Option.getOrThrow(denial(decision)).fix;
        }),
        Array.replicate(`cd ${worktree}`, 4),
      );
    });
  });

  it.effect('names the line, not a command, when it leaves the shell in the main checkout', () => {
    return Effect.gen(function* () {
      const { main, worktree } = yield* repositoryWithTwoWorktrees();

      const decision = yield* decide(worktree, `cd ${main} && (cd ${worktree})`);

      assert.include(Option.getOrThrow(denial(decision)).reason, `This line leaves the shell in ${main}, in the main checkout (${main})`);
    });
  });

  it.effect('gives a lost git -C the fix git -C <worktree>, which the Policy can follow', () => {
    return Effect.gen(function* () {
      const { worktree } = yield* repositoryWithTwoWorktrees();

      const decision = yield* decide(worktree, 'git -C "$(pick)" log', REFUSE);
      const retried = yield* decide(worktree, `git -C ${worktree} log`, REFUSE);

      assert.strictEqual(Option.getOrThrow(denial(decision)).fix, `write the folder as an absolute path, such as git -C ${worktree} log (after a script the line sources, write that cd after it)`);
      assert.strictEqual(retried._tag, 'Allow');
    });
  });

  it.effect('reads git -C through a variable the line sets, which places the command', () => {
    return Effect.gen(function* () {
      const { main, worktree } = yield* repositoryWithTwoWorktrees();

      const inMain = yield* decide(worktree, `D=${main}; git -C "$D" log`, REFUSE);
      const inWorktree = yield* decide(worktree, `D=${worktree}; git -C "$D" log`, REFUSE);

      assert.include(Option.getOrThrow(denial(inMain)).reason, `in the main checkout (${main})`);
      assert.strictEqual(inWorktree._tag, 'Allow');
    });
  });

  it.effect('refuses, with unknown set to refuse, what moves the shell out of sight: a function, a sourced script, env -C or git -C with an unknown value, a script read in part', () => {
    return Effect.gen(function* () {
      const { worktree } = yield* repositoryWithTwoWorktrees();

      const decisions = yield* Effect.forEach(
        ['go() { cd /srv; }; go; ls', 'source env.sh', 'eval "$SETUP"', 'env -C "$X" ls', 'git -C "$X" log', "bash -c 'if true; then'"],
        (line) => {
          return decide(worktree, line, REFUSE);
        },
        {
          concurrency: 1,
        },
      );

      const refusals = Array.getSomes(Array.map(decisions, denial));

      assert.strictEqual(refusals.length, 6);
      assert.include(pipe(Array.head(refusals), Option.map(Struct.get('reason')), Option.getOrThrow), '`ls` runs in a folder');
    });
  });

  it.effect('refuses, with unknown set to refuse, a call of a function that moves after a branch that may not run removed or redefined it', () => {
    return Effect.gen(function* () {
      const { main, worktree } = yield* repositoryWithTwoWorktrees();

      const decisions = yield* Effect.forEach(
        [`go() { cd ${main}; }; true || go() { :; }; go; git commit -am x`, `go() { cd ${main}; }; if false; then unset -f go; fi; go; git commit -am x`],
        (line) => {
          return decide(worktree, line, REFUSE);
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(Array.map(decisions, Struct.get('_tag')), ['Deny', 'Deny']);
    });
  });

  it.effect('refuses a child shell that runs in the main checkout through what the line exported to it', () => {
    return Effect.gen(function* () {
      const { main, worktree } = yield* repositoryWithTwoWorktrees();

      const lines = [`export D=${main}; sh -c 'git -C "$D" commit -am x'`, `set -a; D=${main}; sh -c 'git -C "$D" commit -am x'`, `D=${worktree}; D=${main} sh -c 'git -C "$D" commit -am x'`];

      const decisions = yield* Effect.forEach(
        lines,
        (line) => {
          return decide(worktree, line);
        },
        {
          concurrency: 1,
        },
      );

      const refusedFunction = yield* decide(worktree, `go() { cd ${main}; }; export -f go; bash -c 'go && git commit -am x'`, REFUSE);

      assert.deepStrictEqual(Array.map(decisions, Struct.get('_tag')), ['Deny', 'Deny', 'Deny']);
      assert.strictEqual(refusedFunction._tag, 'Deny');
    });
  });

  it.effect('lets a child shell run where its parent is, with a variable the line did not export', () => {
    return Effect.gen(function* () {
      const { main, worktree } = yield* repositoryWithTwoWorktrees();

      const decision = yield* decide(worktree, `D=${main}; sh -c 'git -C "$D" log'`);

      assert.strictEqual(decision._tag, 'Allow');
    });
  });
});
