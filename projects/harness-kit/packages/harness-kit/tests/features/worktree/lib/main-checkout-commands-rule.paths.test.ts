import { assert, layer } from '@effect/vitest';
import { Array, Effect, Option, Path, Result } from 'effect';

import { MAIN_CHECKOUT_COMMANDS_CONSTRUCTOR } from '#src/features/worktree/lib/main-checkout-commands-constructor.ts';
import { decide, denial, type MainCheckoutOptions, question, repositoryWithTwoWorktrees } from '#tests/helpers/main-checkout-world.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The options that refuse a path in the main checkout a command names.
 */
const PATHS: MainCheckoutOptions = {
  paths: 'refuse',
};

layer(SESSION_STATE_LAYER)('MAIN_CHECKOUT_COMMANDS_CONSTRUCTOR with paths set to refuse', (it) => {
  it.effect('refuses a command that names a file of the main checkout, with the same command on the worktree file as the fix', () => {
    return Effect.gen(function* () {
      const { main, worktree } = yield* repositoryWithTwoWorktrees();

      const decision = yield* decide(worktree, `cat ${main}/README.md`, PATHS);
      const refusal = Option.getOrThrow(denial(decision));

      assert.strictEqual(refusal.reason, `\`cat ${main}/README.md\` names ${main}/README.md, in the main checkout (${main}) from the worktree ${worktree}, whose files the session and other agents are working on.`);
      assert.strictEqual(refusal.fix, `cat ${worktree}/README.md`);
    });
  });

  it.effect('reads a path behind --flag=, a ~, a variable the line sets and a .. out of the worktree', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { main, worktree } = yield* repositoryWithTwoWorktrees();
      const up = path.relative(worktree, main);

      const flagged = yield* decide(worktree, `tsc --outDir=${main}/dist`, PATHS);
      const variable = yield* decide(worktree, `D=${main}; ls "$D/src"`, PATHS);
      const climbing = yield* decide(worktree, `ls ${up}/src`, PATHS);

      assert.include(Option.getOrThrow(denial(flagged)).reason, `\`tsc --outDir=${main}/dist\` names`);
      assert.strictEqual(Option.getOrThrow(denial(flagged)).fix, `tsc --outDir=${worktree}/dist`);
      assert.strictEqual(Option.getOrThrow(denial(variable)).fix, `ls ${worktree}/src`);
      assert.include(Option.getOrThrow(denial(climbing)).reason, `names ${main}/src`);
    });
  });

  it.effect('refuses a redirection into the main checkout, with the worktree file as the fix', () => {
    return Effect.gen(function* () {
      const { main, worktree } = yield* repositoryWithTwoWorktrees();

      const decision = yield* decide(worktree, `echo hi > ${main}/notes.txt`, PATHS);
      const refusal = Option.getOrThrow(denial(decision));

      assert.include(refusal.reason, `This line writes to or reads ${main}/notes.txt, in the main checkout (${main})`);
      assert.strictEqual(refusal.fix, `redirect to ${worktree}/notes.txt instead`);
    });
  });

  it.effect('allows the paths of worktrees, of the main checkout git dir, outside the repository, and any path with paths left at ignore', () => {
    return Effect.gen(function* () {
      const { main, other, worktree } = yield* repositoryWithTwoWorktrees();

      const decisions = yield* Effect.forEach(
        [`cat ${worktree}/README.md`, `cat ${other}/README.md`, `cat ${main}/.git/HEAD`, 'cat /etc/hosts > /tmp/hosts', 'cat src/../README.md', `git -C ${worktree} log`],
        (line) => {
          return decide(worktree, line, PATHS);
        },
        {
          concurrency: 1,
        },
      );

      const ignored = yield* decide(worktree, `cat ${main}/README.md`);

      assert.deepStrictEqual(
        Array.map([...decisions, ignored], ({ _tag }) => {
          return _tag;
        }),
        ['Allow', 'Allow', 'Allow', 'Allow', 'Allow', 'Allow', 'Allow'],
      );
    });
  });

  it.effect('reads an attached short option and a NAME=value argument, and keeps going past a path it cannot resolve', () => {
    return Effect.gen(function* () {
      const { main, worktree } = yield* repositoryWithTwoWorktrees();

      const included = yield* decide(worktree, `cc -I${main}/include a.c`, PATHS);
      const destination = yield* decide(worktree, `make install DESTDIR=${main}/out`, PATHS);
      const unresolvable = yield* decide(worktree, `cat ${main}/.git/HEAD/x ${main}/notes.txt`, PATHS);

      assert.strictEqual(Option.getOrThrow(denial(included)).fix, `cc -I${worktree}/include a.c`);
      assert.strictEqual(Option.getOrThrow(denial(destination)).fix, `make install DESTDIR=${worktree}/out`);
      assert.include(Option.getOrThrow(denial(unresolvable)).reason, `names ${main}/notes.txt`);
    });
  });

  it.effect('allows the folder that holds the worktrees, a new worktree in it, and a word that is text rather than a path', () => {
    return Effect.gen(function* () {
      const { main, worktree } = yield* repositoryWithTwoWorktrees();

      const decisions = yield* Effect.forEach(
        ['ls ..', `git worktree add ${worktree}/../fresh -b fresh`, `git commit --allow-empty -m "${main}/src/a.ts is broken"`],
        (line) => {
          return decide(worktree, line, PATHS);
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(
        Array.map(decisions, ({ _tag }) => {
          return _tag;
        }),
        ['Allow', 'Allow', 'Allow'],
      );
    });
  });

  it.effect('names ignore as a loosening of a central refuse', () => {
    return Effect.sync(() => {
      const ignored = MAIN_CHECKOUT_COMMANDS_CONSTRUCTOR.requireLoosenings(PATHS, {});
      const kept = MAIN_CHECKOUT_COMMANDS_CONSTRUCTOR.requireLoosenings({}, PATHS);

      assert.deepStrictEqual([ignored, kept], [Result.succeed(['paths: ignore in place of refuse']), Result.succeed([])]);
    });
  });

  it.effect('asks with the decision ask, carrying the fix in its reason', () => {
    return Effect.gen(function* () {
      const { main, worktree } = yield* repositoryWithTwoWorktrees();

      const decision = yield* decide(worktree, `cat ${main}/README.md`, {
        decision: 'ask',
        paths: 'refuse',
      });

      assert.include(Option.getOrThrow(question(decision)).reason, `Instead: cat ${worktree}/README.md`);
    });
  });
});
