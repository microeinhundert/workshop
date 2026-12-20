import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/git/testing';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, Option, Path, Result } from 'effect';

import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';
import { MAIN_CHECKOUT_COMMANDS_CONSTRUCTOR } from '#src/features/worktree/lib/main-checkout-commands-constructor.ts';
import { inMainCheckout } from '#src/features/worktree/model/main-checkout-commands.ts';
import { repositoryWithWorktree } from '#tests/helpers/git-checkout.ts';
import { placedAt } from '#tests/helpers/project-repositories.ts';
import { bashIn } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * Runs the Policy with the given options on a Bash call of the command from the folder, placed there as the kit places
 * a configured Policy.
 */
const decide = Effect.fnUntraced(function* (
  cwd: string,
  command: string,
  options: {
    readonly decision?: 'ask' | 'deny';
  } = {},
) {
  const rule = yield* Effect.fromResult(MAIN_CHECKOUT_COMMANDS_CONSTRUCTOR.requireRule(options));

  return yield* rule.run(bashIn(cwd, command)).pipe(placedAt(cwd));
});

/**
 * A repository with a linked worktree below `.claude/worktrees/agent` and a second one beside it, `other`.
 */
const repositoryWithTwoWorktrees = Effect.fnUntraced(function* () {
  const path = yield* Path.Path;
  const world = yield* repositoryWithWorktree(false);
  const other = path.join(world.main, '.claude', 'worktrees', 'other');

  yield* git(world.main, ['worktree', 'add', '--quiet', '--detach', other]);

  return {
    ...world,
    other,
  };
});

/**
 * The Deny a Decision is, failing the test for any other answer.
 */
const denial = (decision: Decision) => {
  assert.strictEqual(decision._tag, 'Deny');

  return Option.liftPredicate(decision, DecisionSchema.guards.Deny);
};

layer(SESSION_STATE_LAYER)('MAIN_CHECKOUT_COMMANDS_CONSTRUCTOR', (it) => {
  it.effect('is a built-in constructor named main-checkout-commands that runs on Bash calls before they run', () => {
    return Effect.gen(function* () {
      const found = Array.findFirst(BUILT_IN_CONSTRUCTORS, (constructor) => {
        return constructor.name === 'main-checkout-commands';
      });

      const rule = yield* Effect.fromResult(MAIN_CHECKOUT_COMMANDS_CONSTRUCTOR.requireRule({}));

      assert.isTrue(Option.isSome(found));
      assert.deepStrictEqual(rule.events, ['PreToolUse']);
      assert.deepStrictEqual(rule.tools, ['Bash']);
    });
  });

  it.effect('refuses a cd into the main checkout from a worktree, naming the command, the main checkout and the same command in the worktree', () => {
    return Effect.gen(function* () {
      const { main, worktree } = yield* repositoryWithTwoWorktrees();

      const decision = yield* decide(worktree, `cd ${main} && npm install`);
      const refusal = denial(decision);

      assert.isTrue(Option.isSome(refusal));
      assert.include(Option.getOrThrow(refusal).reason, 'npm install');
      assert.include(Option.getOrThrow(refusal).reason, main);
      assert.include(Option.getOrThrow(refusal).fix, `cd ${worktree} && npm install`);
    });
  });

  it.effect('refuses a folder below the main checkout, and a relative cd that climbs into it', () => {
    return Effect.gen(function* () {
      const { main, worktree } = yield* repositoryWithTwoWorktrees();

      const below = yield* decide(worktree, `cd ${main}/projects && ls`);
      const climbing = yield* decide(worktree, 'cd ../../.. && ls');

      assert.strictEqual(below._tag, 'Deny');
      assert.strictEqual(climbing._tag, 'Deny');
    });
  });

  it.effect('refuses git -C into the main checkout and names git -C of the worktree as the fix', () => {
    return Effect.gen(function* () {
      const { main, worktree } = yield* repositoryWithTwoWorktrees();

      const decision = yield* decide(worktree, `git -C ${main} commit -m wip`);
      const refusal = denial(decision);

      assert.isTrue(Option.isSome(refusal));
      assert.include(Option.getOrThrow(refusal).reason, `git -C ${main} commit -m wip`);
      assert.include(Option.getOrThrow(refusal).fix, `git -C ${worktree} commit -m wip`);
    });
  });

  it.effect('refuses a command after a pushd into the main checkout, and allows it again after the popd', () => {
    return Effect.gen(function* () {
      const { main, worktree } = yield* repositoryWithTwoWorktrees();

      const pushed = yield* decide(worktree, `pushd ${main} && make`);
      const popped = yield* decide(worktree, `pushd ${main} && popd && make`);

      assert.strictEqual(pushed._tag, 'Deny');
      assert.strictEqual(popped._tag, 'Allow');
    });
  });

  it.effect('keeps the subfolder and the quoting of the command in the fix', () => {
    return Effect.gen(function* () {
      const { main, worktree } = yield* repositoryWithTwoWorktrees();

      const below = yield* decide(worktree, `cd ${main}/projects/site && npm test`);
      const quoted = yield* decide(worktree, `git -C ${main} commit -m "two words"`);

      assert.include(Option.getOrThrow(denial(below)).fix, `cd ${worktree}/projects/site && npm test`);
      assert.include(Option.getOrThrow(denial(quoted)).fix, `git -C ${worktree} commit -m 'two words'`);
    });
  });

  it.effect('writes the fix as a command line that runs as written, a newline inside a word included', () => {
    return Effect.gen(function* () {
      const { main, worktree } = yield* repositoryWithTwoWorktrees();

      const lines = yield* decide(worktree, `git -C ${main} commit -m "first\nsecond"`);

      assert.include(Option.getOrThrow(denial(lines)).fix, `commit -m 'first\nsecond'`);
    });
  });

  it.effect('refuses a line that ends in the main checkout, which the next call would start in, but not one that only passes through', () => {
    return Effect.gen(function* () {
      const { main, worktree } = yield* repositoryWithTwoWorktrees();

      const ending = yield* decide(worktree, `cd ${main}/projects/site`);
      const pushed = yield* decide(worktree, `ls && pushd ${main}`);
      const passing = yield* decide(worktree, `cd ${main} && cd ${worktree} && ls`);

      assert.strictEqual(Option.getOrThrow(denial(ending)).fix, `cd ${worktree}/projects/site`);
      assert.include(Option.getOrThrow(denial(ending)).reason, 'leaves the shell in the main checkout');
      assert.strictEqual(pushed._tag, 'Deny');
      assert.strictEqual(passing._tag, 'Allow');
    });
  });

  it.effect("keeps git's other global options and the command's variables in the fix, and moves only git's -C", () => {
    return Effect.gen(function* () {
      const { main, worktree } = yield* repositoryWithTwoWorktrees();

      const optioned = yield* decide(worktree, `GIT_PAGER=cat git -C ${main} -c core.pager=less log`);
      const other = yield* decide(worktree, `cd ${main} && make -C sub all`);

      assert.strictEqual(Option.getOrThrow(denial(optioned)).fix, `GIT_PAGER=cat git -C ${worktree} -c 'core.pager=less' log`);
      assert.strictEqual(Option.getOrThrow(denial(other)).fix, `cd ${worktree} && make -C sub all`);
    });
  });

  it.effect('allows every command of a worktree of a bare repository, which has no main checkout', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { main } = yield* repositoryWithTwoWorktrees();
      const parent = yield* temporaryDirectory();
      const bare = path.join(parent, 'repo.git');
      const worktree = path.join(parent, 'wt');

      yield* git(parent, ['clone', '--quiet', '--bare', main, bare]);
      yield* git(bare, ['worktree', 'add', '--quiet', '--detach', worktree]);

      const plain = yield* decide(worktree, 'ls');
      const sibling = yield* decide(worktree, `cd ${parent} && ls`);

      assert.strictEqual(plain._tag, 'Allow');
      assert.strictEqual(sibling._tag, 'Allow');
    });
  });

  it.effect('never counts the calling worktree as the main checkout, even where git lists no worktree', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const checkouts = {
        mainRoot: '/repo',
        worktree: '/repo/.claude/worktrees/agent',
        worktrees: [],
      };

      assert.isFalse(inMainCheckout(path, '/repo/.claude/worktrees/agent/src', checkouts));
      assert.isTrue(inMainCheckout(path, '/repo/src', checkouts));
    });
  });

  it.effect('allows commands that stay in the worktree, from its root or a folder below it', () => {
    return Effect.gen(function* () {
      const { worktree } = yield* repositoryWithTwoWorktrees();

      const inside = yield* decide(worktree, `cd ${worktree} && ls`);
      const plain = yield* decide(worktree, 'ls');
      const below = yield* decide(`${worktree}/packages`, `git -C ${worktree} status`);

      assert.strictEqual(inside._tag, 'Allow');
      assert.strictEqual(plain._tag, 'Allow');
      assert.strictEqual(below._tag, 'Allow');
    });
  });

  it.effect("allows another worktree's folder, though it lies below the main checkout", () => {
    return Effect.gen(function* () {
      const { other, worktree } = yield* repositoryWithTwoWorktrees();

      const decision = yield* decide(worktree, `cd ${other} && ls`);

      assert.strictEqual(decision._tag, 'Allow');
    });
  });

  it.effect('allows every command of a call from the main checkout', () => {
    return Effect.gen(function* () {
      const { main } = yield* repositoryWithTwoWorktrees();

      const decision = yield* decide(main, `cd ${main} && npm install`);

      assert.strictEqual(decision._tag, 'Allow');
    });
  });

  it.effect('allows every command of a call from outside a repository', () => {
    return Effect.gen(function* () {
      const { main } = yield* repositoryWithTwoWorktrees();
      const elsewhere = yield* temporaryDirectory();

      const decision = yield* decide(elsewhere, `cd ${main} && ls`);

      assert.strictEqual(decision._tag, 'Allow');
    });
  });

  it.effect('allows a folder the parser cannot follow', () => {
    return Effect.gen(function* () {
      const { worktree } = yield* repositoryWithTwoWorktrees();

      const decision = yield* decide(worktree, 'cd "$SOMEWHERE" && ls');

      assert.strictEqual(decision._tag, 'Allow');
    });
  });

  it.effect('asks instead of refusing with the decision option set to ask', () => {
    return Effect.gen(function* () {
      const { main, worktree } = yield* repositoryWithTwoWorktrees();

      const decision = yield* decide(worktree, `cd ${main} && ls`, {
        decision: 'ask',
      });

      assert.strictEqual(decision._tag, 'Ask');
    });
  });

  it.effect('names ask as a loosening of a refusing central entry', () => {
    return Effect.sync(() => {
      const loosened = MAIN_CHECKOUT_COMMANDS_CONSTRUCTOR.requireLoosenings(
        {},
        {
          decision: 'ask',
        },
      );

      const kept = MAIN_CHECKOUT_COMMANDS_CONSTRUCTOR.requireLoosenings(
        {
          decision: 'ask',
        },
        {},
      );

      assert.deepStrictEqual(loosened, Result.succeed(['decision: ask in place of deny']));
      assert.deepStrictEqual(kept, Result.succeed([]));
    });
  });
});
