import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Deferred, Duration, Effect, Fiber, Function, Option, Ref, Struct } from 'effect';
import { TestClock } from 'effect/testing';

import { Forge } from '#src/features/forge/model/forge.ts';
import { pushTargetRule } from '#src/features/git/lib/push-target-policy.ts';
import type { OpenPullRequest } from '#src/features/git/model/pull-request-heads.ts';
import { PushTargetOptionsSchema } from '#src/features/git/model/push-target.ts';
import { allRefused, bashIn, guardRule, inOrder, judge, noneRefused, reasonOf, reasonsOf, WORK } from '#tests/helpers/command-guards.ts';
import { onBranch, type ScriptedRepositories } from '#tests/helpers/scripted-git.ts';
import { hangingForge, type Listing, listingForge } from '#tests/helpers/stand-in-forge.ts';

/**
 * The rule with the default options.
 */
const RULE = guardRule(PushTargetOptionsSchema, pushTargetRule, {});

/**
 * The pull request #1462 whose head is `feature/abc-7-x`.
 */
const TRACKED: OpenPullRequest = {
  head: 'feature/abc-7-x',
  number: 1462,
};

/**
 * The stand-in repository on the given branch, which tracks the given branch of `origin` (none: no upstream).
 */
const onTracking = (branch: string, upstream = Option.none<string>()): ScriptedRepositories => {
  const tracking = Option.match(upstream, {
    onNone: Function.constant({}),
    onSome: (tracked) => {
      return {
        [`config --get branch.${branch}.merge`]: `refs/heads/${tracked}`,
        [`config --get branch.${branch}.remote`]: 'origin',
      };
    },
  });

  return {
    [WORK.repository]: Struct.assign(onBranch(branch), tracking),
  };
};

/**
 * The answers to commands run from a branch with the given forge listing, with what the forge was asked.
 */
const pushesFrom = Effect.fnUntraced(function* (repositories: ScriptedRepositories, listing: Listing, commands: readonly string[]) {
  const { forge, inputs } = yield* listingForge(listing);

  const answers = yield* inOrder(commands, (command) => {
    return judge(RULE, repositories, bashIn(command)).pipe(Effect.provideService(Forge, forge));
  });

  return {
    answers,
    asked: yield* Ref.get(inputs),
  };
});

layer(NodeServices.layer)('pushTargetRule pull-request heads', (it) => {
  it.effect('refuses a bare push from a -2 and a -12 copy, naming the head to push to and the pull request, after asking for open pull requests', () => {
    return Effect.gen(function* () {
      const fromTwo = yield* pushesFrom(onTracking('feature/abc-7-x-2'), [TRACKED], ['git push']);
      const fromTwelve = yield* pushesFrom(onTracking('feature/abc-7-x-12'), [TRACKED], ['git push']);

      assert.deepStrictEqual(reasonOf(fromTwo.answers[0] ?? ''), 'Blocked: this push writes to feature/abc-7-x-2, and pull request #1462 for ABC-7 tracks feature/abc-7-x.');
      assert.include(fromTwelve.answers[0], 'git push origin HEAD:refs/heads/feature/abc-7-x');
      assert.deepStrictEqual(fromTwo.asked, [
        {
          head: Option.none(),
          limit: 500,
          state: 'open',
        },
      ]);
    });
  });

  it.effect('refuses an explicit refspec to a third branch and -u origin HEAD from a suffixed copy', () => {
    return Effect.gen(function* () {
      const { answers } = yield* pushesFrom(onTracking('feature/abc-7-x-2'), [TRACKED], ['git push origin HEAD:refs/heads/fix/abc-7-other', 'git push -u origin HEAD']);

      assert.isTrue(allRefused(answers));
    });
  });

  it.effect('passes a bare push from the tracked branch, an explicit refspec at the head and -u origin HEAD from the tracked branch', () => {
    return Effect.gen(function* () {
      const { answers } = yield* pushesFrom(onTracking('feature/abc-7-x', Option.some('feature/abc-7-x')), [TRACKED], ['git push', 'git push origin HEAD:refs/heads/feature/abc-7-x', 'git push -u origin HEAD']);

      assert.isTrue(noneRefused(answers));
    });
  });

  it.effect('passes stray-branch deletes by refspec and by --delete', () => {
    return Effect.gen(function* () {
      const { answers } = yield* pushesFrom(onTracking('feature/abc-7-x'), [TRACKED], ['git push origin :refs/heads/feature/abc-7-x-2', 'git push --delete origin feature/abc-7-x-2']);

      assert.isTrue(noneRefused(answers));
    });
  });

  it.effect('passes an assets/ branch, while another work branch with the key is refused and develop still is beside the exemption', () => {
    return Effect.gen(function* () {
      const { answers } = yield* pushesFrom(onTracking('assets/abc-7-images'), [TRACKED], ['git push origin HEAD:refs/heads/assets/abc-7-images', 'git push origin HEAD:refs/heads/chore/abc-7-other', 'git push origin assets/abc-7-images develop']);

      assert.deepStrictEqual(reasonsOf(answers), ['allow', 'Blocked: this push writes to chore/abc-7-other, and pull request #1462 for ABC-7 tracks feature/abc-7-x.', 'Blocked: this push writes to develop, a shared branch.']);
    });
  });

  it.effect('passes a remote other than origin and --tags, and refuses a branch ref beside --tags or --delete and beside push options', () => {
    return Effect.gen(function* () {
      const { answers } = yield* pushesFrom(
        onTracking('feature/abc-7-x-2'),
        [TRACKED],
        [
          'git push fork HEAD:refs/heads/feature/abc-7-x-2',
          'git push --tags origin',
          'git push --tags origin HEAD:refs/heads/feature/abc-7-x-2',
          'git push --delete origin HEAD:refs/heads/feature/abc-7-x-2',
          'git push -o ci.skip origin HEAD:refs/heads/feature/abc-7-x-2',
          'git push --push-option ci.skip origin HEAD:refs/heads/feature/abc-7-x-2',
          'git push -o ci.skip origin HEAD:develop',
        ],
      );

      assert.deepStrictEqual(answers.slice(0, 2), ['allow', 'allow']);
      assert.isTrue(allRefused(answers.slice(2)));
      assert.strictEqual(reasonOf(answers[6] ?? ''), 'Blocked: this push writes to develop, a shared branch.');
    });
  });

  it.effect('passes a bare push on a branch that tracks another remote, and refuses an explicit origin push from it', () => {
    return Effect.gen(function* () {
      const repositories = {
        [WORK.repository]: {
          ...onBranch('feature/abc-7-x-2'),
          'config --get branch.feature/abc-7-x-2.merge': 'refs/heads/feature/abc-7-x-2',
          'config --get branch.feature/abc-7-x-2.remote': 'upstream',
        },
      };

      const { answers } = yield* pushesFrom(repositories, [TRACKED], ['git push', 'git push origin HEAD']);

      assert.deepStrictEqual(reasonsOf(answers), ['allow', 'Blocked: this push writes to feature/abc-7-x-2, and pull request #1462 for ABC-7 tracks feature/abc-7-x.']);
    });
  });

  it.effect('passes two open pull requests for one key, no open pull request and a branch without a key', () => {
    return Effect.gen(function* () {
      const twoForKey = yield* pushesFrom(
        onTracking('feature/abc-7-x-2'),
        [
          TRACKED,
          {
            head: 'fix/abc-7-y',
            number: 1463,
          },
        ],
        ['git push'],
      );

      const none = yield* pushesFrom(onTracking('feature/abc-7-x-2'), [], ['git push']);
      const keyless = yield* pushesFrom(onTracking('docs-typo'), [TRACKED], ['git push']);

      assert.isTrue(noneRefused([...twoForKey.answers, ...none.answers, ...keyless.answers]));
    });
  });

  it.effect('passes the first push of an -onto- copy and a refspec to its own branch, and refuses a -2 copy of it or an -onto- suffix on one side only', () => {
    return Effect.gen(function* () {
      const onto: OpenPullRequest = {
        head: 'feature/abc-7-x-onto-main',
        number: 1470,
      };

      const passed = yield* pushesFrom(onTracking('feature/abc-7-x-onto-release'), [onto], ['git push', 'git push origin HEAD:refs/heads/feature/abc-7-x-onto-release']);
      const worktreeCopy = yield* pushesFrom(onTracking('feature/abc-7-x-onto-main-2'), [onto], ['git push']);
      const oneSided = yield* pushesFrom(onTracking('feature/abc-7-x-2'), [onto], ['git push']);

      assert.isTrue(noneRefused(passed.answers));
      assert.isTrue(allRefused([...worktreeCopy.answers, ...oneSided.answers]));
    });
  });

  it.effect('counts a listing that fills the asked limit as unknown and judges one a row short of it', () => {
    return Effect.gen(function* () {
      const rule = guardRule(PushTargetOptionsSchema, pushTargetRule, {
        pullRequestHead: {
          limit: 3,
        },
      });

      const { forge: full, inputs } = yield* listingForge([
        TRACKED,
        {
          head: 'a',
          number: 1,
        },
        {
          head: 'b',
          number: 2,
        },
      ]);

      const { forge: short } = yield* listingForge([
        TRACKED,
        {
          head: 'a',
          number: 1,
        },
      ]);

      const atLimit = yield* judge(rule, onTracking('feature/abc-7-x-2'), bashIn('git push')).pipe(Effect.provideService(Forge, full));
      const belowLimit = yield* judge(rule, onTracking('feature/abc-7-x-2'), bashIn('git push')).pipe(Effect.provideService(Forge, short));
      const [asked] = yield* Ref.get(inputs);

      assert.deepStrictEqual([atLimit === 'allow', belowLimit === 'allow'], [true, false]);
      assert.strictEqual(asked?.limit, 3);
    });
  });

  it.effect('passes silently when no forge is given, when it fails and when it hangs past the timeout', () => {
    return Effect.gen(function* () {
      const withoutForge = yield* judge(RULE, onTracking('feature/abc-7-x-2'), bashIn('git push'));
      const failing = yield* pushesFrom(onTracking('feature/abc-7-x-2'), 'fails', ['git push']);
      const asked = yield* Deferred.make<void>();
      const fiber = yield* judge(RULE, onTracking('feature/abc-7-x-2'), bashIn('git push')).pipe(Effect.provideService(Forge, hangingForge(asked)), Effect.forkChild);

      yield* Deferred.await(asked);
      yield* TestClock.adjust(Duration.seconds(5));
      const hung = yield* Fiber.join(fiber);

      assert.deepStrictEqual([withoutForge, ...failing.answers, hung], ['allow', 'allow', 'allow']);
    });
  });

  it.effect('asks the forge nothing for a push to a deploy branch', () => {
    return Effect.gen(function* () {
      const rule = guardRule(PushTargetOptionsSchema, pushTargetRule, {
        deployBranches: ['stage/*'],
      });

      const { forge, inputs } = yield* listingForge([TRACKED]);

      const answer = yield* judge(rule, onTracking('feature/abc-7-x'), bashIn('git push origin HEAD:refs/heads/stage/abc-7-x')).pipe(Effect.provideService(Forge, forge));

      assert.deepStrictEqual([answer, (yield* Ref.get(inputs)).length], ['allow', 0]);
    });
  });
});
