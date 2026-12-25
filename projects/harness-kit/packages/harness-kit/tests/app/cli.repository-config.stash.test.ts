import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { type Caller, IN_MAIN, IN_WORKTREE, isPassed, isRefusedFor, strays } from '#tests/helpers/repository-policies.ts';

/**
 * How long a case may run: one bundled hook run per command, on a loaded machine.
 */
const CASE_TIMEOUT = 60_000;

/**
 * What the `worktree-stash` Policy refuses a stash with.
 */
const SHARED_STASH = 'Every worktree of the repository shares one stash';

/**
 * The main session in a folder outside any repository.
 */
const OUTSIDE: Caller = {
  ...IN_MAIN,
  folder: 'OUTSIDE',
};

/**
 * Commands that change the stash where they run: `git stash` in its forms, behind git's own options, a variable set in
 * front of it or another command of the line.
 */
const STASHING = ['git stash', 'git stash push -m x', 'git stash branch shelf', 'git stash store abc123', 'git --no-pager stash', 'git -c a=b stash', 'time git stash', 'GIT_TRACE=$(pwd) git stash', 'git add -A && git stash -u', 'git stash list; git stash'];

/**
 * Commands that change the stash in the worktree from the main checkout: git aimed at it, or a folder change into it.
 */
const STASHING_THERE = ['git -C WORKTREE stash', 'git -C "WORKTREE" stash save x', 'cd WORKTREE && git stash', 'cd WORKTREE; git add -A; git stash push', 'cd .claude/worktrees && cd agent && git stash', 'pushd WORKTREE && git stash'];

/**
 * Commands that leave the stash of the worktree as it is: git's four forms that only read it or make an entry without
 * storing it, commands that only name it, and a stash made in the main checkout.
 */
const HARMLESS = ['git stash list', 'git stash show -p', 'git stash apply abc123', 'git stash create', 'git log --grep stash', 'git stash-foo', 'cd MAIN && git stash'];

/**
 * Commands that change no stash of a worktree from the main checkout, whose own stash is a person's: a stash there,
 * also after a command aimed at the worktree, and one in a folder git does not know.
 */
const IN_PLACE = ['git stash', 'git -C WORKTREE status && git stash', 'git -C WORKTREE status && git stash list', 'cd ~/nowhere && git stash'];

layer(NodeServices.layer, {
  excludeTestServices: true,
})("The repository's worktree-stash Policy", (it) => {
  it.effect.each([
    {
      caller: IN_WORKTREE,
      commands: STASHING,
      from: 'from the worktree',
    },
    {
      caller: IN_MAIN,
      commands: STASHING_THERE,
      from: 'from the main checkout',
    },
  ])(
    'refuses a command that changes the stash in a linked worktree, $from',
    ({ caller, commands }) => {
      return Effect.gen(function* () {
        const passed = yield* strays(caller, commands, isRefusedFor(SHARED_STASH));

        assert.deepStrictEqual(passed, []);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect.each([
    {
      caller: IN_WORKTREE,
      commands: HARMLESS,
      kind: 'one in the worktree that leaves its stash as it is',
    },
    {
      caller: IN_MAIN,
      commands: IN_PLACE,
      kind: 'a stash in the main checkout',
    },
    {
      caller: OUTSIDE,
      commands: ['git stash'],
      kind: 'a stash outside any repository',
    },
  ])(
    'lets any other command pass: $kind',
    ({ caller, commands }) => {
      return Effect.gen(function* () {
        const refused = yield* strays(caller, commands, isPassed);

        assert.deepStrictEqual(refused, []);
      });
    },
    CASE_TIMEOUT,
  );
});
