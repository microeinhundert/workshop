import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Option, Ref, Struct } from 'effect';

import { ForgeTarget, type ForgeTargetValue } from '#src/features/forge/model/forge-target.ts';
import { Forge } from '#src/features/forge/model/forge.ts';
import { mergeMethodRule } from '#src/features/git/lib/merge-method-rule.ts';
import { MergeMethodOptionsSchema } from '#src/features/git/model/merge-method.ts';
import { allRefused, bashIn, guardRule, inOrder, judge, noneRefused, reasonOf, WORK } from '#tests/helpers/command-guards.ts';
import { onBranch, type ScriptedRepositories } from '#tests/helpers/scripted-git.ts';
import { basedForge, standInForge } from '#tests/helpers/stand-in-forge.ts';

/**
 * The rule that keeps squashes off `staging` and `stage/*`.
 */
const RULE = guardRule(MergeMethodOptionsSchema, mergeMethodRule, {
  rules: [
    {
      forbid: ['squash'],
      onto: ['staging', 'stage/*'],
    },
  ],
});

/**
 * The stand-in repository on the given branch.
 */
const on = (branch: string): ScriptedRepositories => {
  return {
    [WORK.repository]: onBranch(branch),
  };
};

/**
 * The answers to `gh` commands whose pull requests have the given base, on a feature branch.
 */
const ghMerges = Effect.fnUntraced(function* (base: string, commands: readonly string[]) {
  const { forge } = yield* basedForge(base);

  return yield* inOrder(commands, (command) => {
    return judge(RULE, on('feature/abc-1-x'), bashIn(command)).pipe(Effect.provideService(Forge, forge));
  });
});

/**
 * The `gh pr merge` squashes the reference harness refuses onto staging and allows onto develop.
 */
const GH_SQUASHES = [
  'gh pr merge 123 --squash',
  'gh pr merge --squash 123',
  'gh pr merge 123 -s',
  'gh pr merge 123 --squash --delete-branch',
  'gh pr merge https://forge.example/team/app/pull/123 --squash',
  'gh pr merge feature/abc-1-x --squash',
  'gh pr merge --squash',
];

/**
 * The `git merge` squashes refused while on staging.
 */
const GIT_SQUASHES = ['git merge --squash feature/x', 'git -c core.pager=cat merge --squash feature/x', 'git -C . merge --squash feature/x', 'git --no-pager merge --squash feature/x'];

layer(NodeServices.layer)('mergeMethodRule', (it) => {
  it.effect('refuses a squash of a pull request onto staging or a stage/* base, by number, URL, branch or the current branch, and allows it onto develop', () => {
    return Effect.gen(function* () {
      const onStaging = yield* ghMerges('staging', GH_SQUASHES);
      const onStage = yield* ghMerges('stage/abc-1', ['gh pr merge 123 --squash']);
      const onDevelop = yield* ghMerges('develop', GH_SQUASHES);

      assert.isTrue(allRefused([...onStaging, ...onStage]));
      assert.isTrue(noneRefused(onDevelop));
    });
  });

  it.effect('reads the merge itself after an earlier merge word, on staging and on develop', () => {
    return Effect.gen(function* () {
      const commands = ['echo merge && gh pr merge 123 --squash', 'git config merge.tool vimdiff && gh pr merge 123 --squash', 'git log --oneline | grep merge; gh pr merge 123 -s'];
      const onStaging = yield* ghMerges('staging', commands);
      const onDevelop = yield* ghMerges('develop', commands);

      assert.isTrue(allRefused(onStaging));
      assert.isTrue(noneRefused(onDevelop));
    });
  });

  it.effect('allows an echoed squash, other methods, reads and a merge without a method onto staging', () => {
    return Effect.gen(function* () {
      const answers = yield* ghMerges('staging', ['echo merge --squash && gh pr merge', 'echo merge --squash; gh pr merge 123 --merge', 'gh pr merge 123 --merge', 'gh pr merge 123 --rebase', 'gh pr view 123', 'gh pr list --base staging']);

      assert.isTrue(noneRefused(answers));
    });
  });

  it.effect('names the pull request, not a body value, and refuses when the base is unknown or no forge answers', () => {
    return Effect.gen(function* () {
      const [named] = yield* ghMerges('staging', ['gh pr merge --squash --body staging 123']);
      const withoutForge = yield* judge(RULE, on('feature/abc-1-x'), bashIn('gh pr merge 123 --squash'));
      const { forge, inputs } = yield* basedForge('staging');
      yield* judge(RULE, on('feature/abc-1-x'), bashIn('gh pr merge --squash --body staging 123')).pipe(Effect.provideService(Forge, forge));

      assert.strictEqual(reasonOf(withoutForge), 'Blocked: a squash merge of pull request 123 is refused until its base branch is known.');
      assert.include(withoutForge, 'gh pr view 123 --json baseRefName');
      const asked = yield* Ref.get(inputs);

      assert.include(named, 'gh pr merge 123 --merge');
      assert.deepStrictEqual(asked, [
        {
          number: 123,
        },
      ]);
    });
  });

  it.effect('reads the pull request from the repository and the folder its command names', () => {
    return Effect.gen(function* () {
      const targets = yield* Ref.make<readonly ForgeTargetValue[]>([]);
      const { forge: based } = yield* basedForge('staging');

      const forge = standInForge({
        prGet: (input) => {
          return Effect.flatMap(Effect.service(ForgeTarget), (target) => {
            return Effect.andThen(Ref.update(targets, Array.append(target)), based.prGet(input));
          });
        },
      });

      yield* inOrder(['gh pr merge 123 --squash --repo other/repo', 'gh pr merge 123 -R other/two --squash', 'GH_REPO=other/three gh pr merge 123 --squash', 'gh pr merge 123 --squash'], (command) => {
        return judge(RULE, on('feature/abc-1-x'), bashIn(command)).pipe(Effect.provideService(Forge, forge));
      });

      const asked = yield* Ref.get(targets);

      assert.deepStrictEqual(Array.map(asked, Struct.get('repository')), [Option.some('other/repo'), Option.some('other/two'), Option.some('other/three'), Option.none()]);
      assert.deepStrictEqual(Array.map(asked, Struct.get('folder')), Array.replicate(Option.some(WORK.repository), 4));
    });
  });

  it.effect('reads the repository of a `-R host/owner/name` as owner/name', () => {
    return Effect.gen(function* () {
      const targets = yield* Ref.make<readonly ForgeTargetValue[]>([]);
      const { forge: based } = yield* basedForge('staging');

      const forge = standInForge({
        prGet: (input) => {
          return Effect.flatMap(Effect.service(ForgeTarget), (target) => {
            return Effect.andThen(Ref.update(targets, Array.append(target)), based.prGet(input));
          });
        },
      });

      yield* judge(RULE, on('feature/abc-1-x'), bashIn('gh pr merge 123 --squash -R github.com/other/repo')).pipe(Effect.provideService(Forge, forge));

      const asked = yield* Ref.get(targets);

      assert.deepStrictEqual(Array.map(asked, Struct.get('repository')), [Option.some('other/repo')]);
    });
  });

  it.effect('refuses a git squash on staging or a stage/* branch, naming git merge --no-ff, and after a switch, a checkout, a quoted name or git options before the switch', () => {
    return Effect.gen(function* () {
      const onStaging = yield* inOrder(GIT_SQUASHES, (command) => {
        return judge(RULE, on('staging'), bashIn(command));
      });

      const onStage = yield* judge(RULE, on('stage/abc-1'), bashIn('git merge --squash feature/x'));

      const switched = yield* inOrder(
        [
          'git switch staging && git merge --squash x',
          'git checkout staging && git merge --squash x',
          'git checkout -b stage/abc-9-x && git merge --squash x',
          'git switch "staging" && git merge --squash x',
          "git switch 'staging' && git merge --squash x",
          'git switch "stage/abc-9" && git merge --squash x',
          'git switch -c "stage/abc-9" && git merge --squash x',
          "zsh -ic 'git switch staging && git merge --squash x'",
          'git -c advice.detachedHead=false switch staging && git merge --squash x',
          'git -C . switch staging && git merge --squash x',
          'git --no-pager switch staging && git merge --squash x',
          'git --git-dir .git switch staging && git merge --squash x',
        ],
        (command) => {
          return judge(RULE, on('develop'), bashIn(command));
        },
      );

      assert.isTrue(allRefused([...onStaging, onStage, ...switched]));
      assert.include(onStaging[0], 'git merge --no-ff feature/x');
    });
  });

  it.effect('allows a git squash on develop, other merges and other commands', () => {
    return Effect.gen(function* () {
      const onDevelop = yield* inOrder(['git merge --squash x', 'git merge --no-ff x', 'git merge --squash -s ours x', 'git switch "develop" && git merge --squash x', 'git rebase staging', 'git status'], (command) => {
        return judge(RULE, on('develop'), bashIn(command));
      });

      const onStaging = yield* inOrder(['git merge --no-ff x', 'git merge x', 'git fetch origin staging', 'git switch develop && git merge --squash x'], (command) => {
        return judge(RULE, on('staging'), bashIn(command));
      });

      assert.isTrue(noneRefused([...onDevelop, ...onStaging]));
    });
  });

  it.effect('allows look-alike branches and refuses switches written without spaces, naming the branch rather than the operator', () => {
    return Effect.gen(function* () {
      const lookAlikes = yield* inOrder(['staging-mirror', 'stagingx', 'stage-old'], (branch) => {
        return judge(RULE, on(branch), bashIn('git merge --squash x'));
      });

      const tight = yield* inOrder(['git switch staging&& git merge --squash x', 'git switch staging;git merge --squash x', 'git switch "staging"&&git merge --squash x', 'git checkout -b stage/abc-9-x&& git merge --squash x'], (command) => {
        return judge(RULE, on('develop'), bashIn(command));
      });

      assert.isTrue(noneRefused(lookAlikes));
      assert.isTrue(allRefused(tight));
      assert.strictEqual(reasonOf(tight[3] ?? ''), 'Blocked: this would put a squashed commit on stage/abc-9-x.');
    });
  });

  it.effect('refuses wrapped squashes, one chained after && and one inside $( … )', () => {
    return Effect.gen(function* () {
      const answers = yield* ghMerges('staging', [
        "zsh -ic 'gh pr merge 123 --squash'",
        'sh -c "gh pr merge 123 --squash"',
        "bash -lc 'gh pr merge 123 -s'",
        "zsh -i -c 'gh pr merge 123 --squash'",
        'gh pr view 123 && gh pr merge 123 --squash',
        'echo "$(gh pr merge 123 --squash)"',
      ]);

      assert.isTrue(allRefused(answers));
    });
  });

  it.effect('reads echoes, commit messages, a grep pattern and backticked prose as inert, and judges a real --no-ff after a quoted squash', () => {
    return Effect.gen(function* () {
      const answers = yield* ghMerges('staging', [
        "echo 'gh pr merge 123 --squash'",
        'git commit -m "gh pr merge 123 --squash"',
        "grep -r 'git merge --squash' .claude",
        'git commit -m "never `gh pr merge 123 --squash`"',
        'git commit -m "gh pr merge 123 --squash" && gh pr merge 123 --merge',
      ]);

      assert.isTrue(noneRefused(answers));
    });
  });

  it.effect('refuses a real squash after a heredoc, after a here-string and after a << inside a quoted string', () => {
    return Effect.gen(function* () {
      const answers = yield* ghMerges('staging', ['git commit -F - <<EOF\nwip\nEOF\ngh pr merge 123 --squash', 'cat <<< "x" && gh pr merge 123 --squash', 'echo "a << b" && gh pr merge 123 --squash']);

      assert.isTrue(allRefused(answers));
    });
  });

  it.effect('still refuses gh and git squashes in lines it cannot read completely, after an earlier merge word too, and allows an unrelated command', () => {
    return Effect.gen(function* () {
      const gh = yield* ghMerges('staging', ['gh pr merge 123 --squash; echo "unterminated', 'echo merge && gh pr merge 123 --squash; echo "unterminated']);
      const git = yield* judge(RULE, on('staging'), bashIn('git -c core.pager=cat merge --squash x; echo "unterminated'));
      const unrelated = yield* judge(RULE, on('staging'), bashIn('git status; echo "unterminated'));

      assert.isTrue(allRefused([...gh, git]));
      assert.strictEqual(unrelated, 'allow');
    });
  });
});
