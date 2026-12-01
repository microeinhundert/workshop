import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, pipe, Predicate, Record, String } from 'effect';

import { pushTargetRule } from '#src/features/git/lib/push-target-rule.ts';
import { PushTargetOptionsSchema } from '#src/features/git/model/push-target.ts';
import { allRefused, bashIn, failureWithoutGit, guardRule, judge, judgeAll, noneRefused, reasonOf, reasonsOf, WORK } from '#tests/helpers/command-guards.ts';
import { onBranch, REMOTE_HEAD, type ScriptedRepositories } from '#tests/helpers/scripted-git.ts';

/**
 * The rule with the shared branches `develop`, `main` and `staging`, its head gate off: no forge is given.
 */
const RULE = guardRule(PushTargetOptionsSchema, pushTargetRule, {
  protectedBranches: ['develop', 'main', 'staging'],
});

/**
 * The rule with the default options, its head gate off.
 */
const DEFAULT_RULE = guardRule(PushTargetOptionsSchema, pushTargetRule, {});

/**
 * A repository on a feature branch that tracks itself.
 */
const FEATURE_REPOSITORY = {
  ...onBranch('feature/abc-1-x'),
  'config --get branch.feature/abc-1-x.merge': 'refs/heads/feature/abc-1-x',
  'config --get branch.feature/abc-1-x.remote': 'origin',
};

/**
 * The stand-in repository on a feature branch that tracks itself.
 */
const ON_FEATURE: ScriptedRepositories = {
  [WORK.repository]: FEATURE_REPOSITORY,
};

/**
 * The stand-in repository on a feature branch that tracks `develop`, as `git switch -c` without `--no-track` leaves it.
 */
const TRACKING_DEVELOP: ScriptedRepositories = {
  [WORK.repository]: {
    ...onBranch('feature/abc-1-x'),
    'config --get branch.feature/abc-1-x.merge': 'refs/heads/develop',
    'config --get branch.feature/abc-1-x.remote': 'origin',
  },
};

layer(NodeServices.layer)('pushTargetRule', (it) => {
  it.effect('shares by default only the default branch origin/HEAD names, else main', () => {
    return Effect.gen(function* () {
      const commands = ['git push origin develop', 'git push origin main', 'git push origin staging'];
      const withHead = yield* judgeAll(DEFAULT_RULE, ON_FEATURE, commands);

      const withoutHead = yield* judgeAll(
        DEFAULT_RULE,
        {
          [WORK.repository]: Record.remove(FEATURE_REPOSITORY, REMOTE_HEAD),
        },
        commands,
      );

      assert.deepStrictEqual(reasonsOf(withHead), ['Blocked: this push writes to develop, a shared branch.', 'allow', 'allow']);
      assert.deepStrictEqual(reasonsOf(withoutHead), ['allow', 'Blocked: this push writes to main, a shared branch.', 'allow']);
    });
  });

  it.effect('refuses every refspec that writes a shared branch, behind -C and -c too', () => {
    return Effect.gen(function* () {
      const answers = yield* judgeAll(RULE, ON_FEATURE, [
        'git push origin develop',
        'git push origin main',
        'git push origin staging',
        'git push origin HEAD:develop',
        'git push origin HEAD:refs/heads/develop',
        'git push --force origin HEAD:refs/heads/main',
        'git push origin +develop',
        'git push origin :develop',
        'git push -u origin develop',
        'git push --repo=fork origin develop',
        `git -C ${WORK.repository} push origin develop`,
        'git -c core.pager=cat push origin develop',
        'git -c "user.name=A B" push origin develop',
      ]);

      assert.isTrue(allRefused(answers));
    });
  });

  it.effect('passes a git option with a feature target, feature refspecs and look-alike names', () => {
    return Effect.gen(function* () {
      const answers = yield* judgeAll(RULE, ON_FEATURE, [
        'git -c core.pager=cat push origin feature/abc-1-x',
        'git push origin HEAD:refs/heads/feature/abc-1-x',
        'git push origin feature/abc-1-x',
        'git push -u origin feature/abc-1-x',
        'git push origin epic/abc-2',
        'git push origin develop-ish',
        'git push origin mainline',
      ]);

      assert.isTrue(noneRefused(answers));
    });
  });

  it.effect('refuses a bare push on a branch that tracks develop, naming --set-upstream-to, and does not blame the upstream for an explicit refspec', () => {
    return Effect.gen(function* () {
      const bare = yield* judge(RULE, TRACKING_DEVELOP, bashIn('git push'));
      const explicit = yield* judge(RULE, TRACKING_DEVELOP, bashIn('git push origin HEAD:refs/heads/feature/abc-1-x'));

      assert.deepStrictEqual([reasonOf(bare), explicit], ['Blocked: this bare push would write to develop, the shared branch feature/abc-1-x tracks.', 'allow']);
      assert.include(bare, '--set-upstream-to');
    });
  });

  it.effect('refuses --all and --branches when a local branch is shared, --mirror always, and passes --tags and --all without a local shared branch', () => {
    return Effect.gen(function* () {
      const withDevelop: ScriptedRepositories = {
        [WORK.repository]: {
          ...FEATURE_REPOSITORY,
          'for-each-ref --format=%(refname:lstrip=2) refs/heads/': 'develop\nfeature/abc-1-x',
        },
      };

      const featureOnly: ScriptedRepositories = {
        [WORK.repository]: {
          ...FEATURE_REPOSITORY,
          'for-each-ref --format=%(refname:lstrip=2) refs/heads/': 'feature/abc-1-x',
        },
      };

      const refused = yield* judgeAll(RULE, withDevelop, ['git push --all origin', 'git push --branches origin', 'git push origin --all', 'git push --mirror origin']);
      const mirror = yield* judge(RULE, featureOnly, bashIn('git push --mirror origin'));
      const passed = yield* judgeAll(RULE, featureOnly, ['git push --all origin', 'git push --tags origin']);
      const tags = yield* judge(RULE, withDevelop, bashIn('git push --tags origin'));

      assert.deepStrictEqual(reasonsOf(refused), Array.replicate('Blocked: this push writes to develop, a shared branch.', 4));
      assert.strictEqual(reasonOf(mirror), 'Blocked: this push writes to develop, a shared branch.');
      assert.isTrue(noneRefused([...passed, tags]));
    });
  });

  it.effect('passes git status, a commit message that mentions develop and an echoed push', () => {
    return Effect.gen(function* () {
      const answers = yield* judgeAll(RULE, ON_FEATURE, ['git status', 'git commit -m "push this to develop later"', "echo 'git push origin develop'"]);

      assert.isTrue(noneRefused(answers));
    });
  });

  it.effect('passes a bare push on a branch that tracks itself and a dry run to develop', () => {
    return Effect.gen(function* () {
      const answers = yield* judgeAll(RULE, ON_FEATURE, ['git push', 'git push --dry-run origin develop', 'git push -n origin develop']);

      assert.isTrue(noneRefused(answers));
    });
  });

  it.effect('spares a push quoted inside a commit message and refuses one chained after &&', () => {
    return Effect.gen(function* () {
      const answers = yield* judgeAll(RULE, ON_FEATURE, ['git commit -m "then git push origin develop"', 'git commit -m wip && git push origin develop']);

      assert.deepStrictEqual(reasonsOf(answers), ['allow', 'Blocked: this push writes to develop, a shared branch.']);
    });
  });

  it.effect('spares a heredoc message that quotes a push and refuses a real develop push after it', () => {
    return Effect.gen(function* () {
      const answers = yield* judgeAll(RULE, ON_FEATURE, ['git commit -F - <<EOF\ngit push origin develop\nEOF', 'git commit -F - <<EOF\nwip\nEOF\ngit push origin develop']);

      assert.deepStrictEqual(reasonsOf(answers), ['allow', 'Blocked: this push writes to develop, a shared branch.']);
    });
  });

  it.effect('reads a backticked push as prose and catches one inside $( … )', () => {
    return Effect.gen(function* () {
      const answers = yield* judgeAll(RULE, ON_FEATURE, ['git commit -m "never run `git push origin develop`"', 'echo "$(git push origin develop)"']);

      assert.deepStrictEqual(reasonsOf(answers), ['allow', 'Blocked: this push writes to develop, a shared branch.']);
    });
  });

  it.effect('does not read a later git fetch as the target', () => {
    return Effect.gen(function* () {
      const answer = yield* judge(RULE, ON_FEATURE, bashIn('git push origin feature/abc-1-x && git fetch origin develop'));

      assert.strictEqual(answer, 'allow');
    });
  });

  it.effect('refuses staging, a bare push and HEAD:refs/heads/develop while standing on a shared branch, advising a new branch rather than the shared one', () => {
    return Effect.gen(function* () {
      const onStaging = {
        [WORK.repository]: onBranch('staging'),
      };

      const answers = yield* judgeAll(RULE, onStaging, ['git push origin staging', 'git push', 'git push origin HEAD:refs/heads/develop']);
      const feature = yield* judge(RULE, ON_FEATURE, bashIn('git push origin HEAD:develop'));

      assert.isTrue(allRefused(answers));
      assert.isTrue(
        Array.every(answers, (answer) => {
          return pipe(answer, String.includes('git switch -c')) && !pipe(answer, String.includes('HEAD:refs/heads/staging'));
        }),
      );
      assert.include(feature, 'git push origin HEAD:refs/heads/feature/abc-1-x');
    });
  });

  it.effect('refuses pushes wrapped in zsh -ic, sh -c, bash -lc and zsh -i -c, a quoted protected refspec and a bare wrapped push that tracks develop', () => {
    return Effect.gen(function* () {
      const answers = yield* judgeAll(RULE, ON_FEATURE, [
        "zsh -ic 'git push origin develop'",
        'sh -c "git push origin develop"',
        "bash -lc 'git push origin develop'",
        "zsh -i -c 'git push origin develop'",
        'git push origin "develop"',
        "git push origin 'HEAD:develop'",
      ]);

      const bare = yield* judge(RULE, TRACKING_DEVELOP, bashIn("bash -lc 'git push'"));
      const quotedFeature = yield* judge(RULE, ON_FEATURE, bashIn('git push origin "feature/abc-1-x"'));

      assert.isTrue(allRefused([...answers, bare]));
      assert.strictEqual(quotedFeature, 'allow');
    });
  });

  it.effect('refuses a push env -S or --split-string runs, in its separate and attached forms', () => {
    return Effect.gen(function* () {
      const answers = yield* judgeAll(RULE, ON_FEATURE, [
        "env -S 'git push origin develop'",
        "env -S'git push origin develop'",
        'env --split-string "git push origin develop"',
        "env --split-string='git push' origin develop",
        "env -S 'git push' origin develop",
      ]);

      assert.deepStrictEqual(reasonsOf(answers), Array.replicate('Blocked: this push writes to develop, a shared branch.', 5));
    });
  });

  it.effect('judges the push itself after an earlier "push" word, and passes "push" in echoed text', () => {
    return Effect.gen(function* () {
      const refused = yield* judgeAll(RULE, ON_FEATURE, ['git config push.default current && git push origin staging', 'echo push && git push origin develop', 'git log | grep push; git push origin main']);
      const passed = yield* judgeAll(RULE, ON_FEATURE, ['echo "push develop staging" && git push origin feature/abc-1-x', 'echo "push origin develop" && git push']);

      assert.isTrue(allRefused(refused));
      assert.isTrue(noneRefused(passed));
    });
  });

  it.effect('refuses a push after do and then, inside { …; }, and under nohup and exec', () => {
    return Effect.gen(function* () {
      const answers = yield* judgeAll(RULE, ON_FEATURE, ['for x in 1; do git push origin develop; done', 'if true; then git push origin develop; fi', '{ git push origin develop; }', 'nohup git push origin develop', 'exec git push origin develop']);

      assert.isTrue(allRefused(answers));
    });
  });

  it.effect('judges every push of a line, naming develop, and passes lines whose pushes all pass', () => {
    return Effect.gen(function* () {
      const refused = yield* judgeAll(RULE, ON_FEATURE, [
        'git push origin feature/abc-1-x; git push origin develop',
        'git fetch && git push origin feature/abc-1-x && git push origin develop',
        'git push origin feature/abc-1-x; git push origin feature/abc-2; git push origin staging',
        'git push origin develop; git push origin develop',
        'git push origin feature/abc-1-x\ngit push origin develop',
      ]);

      const passed = yield* judgeAll(RULE, ON_FEATURE, [
        'git push origin feature/abc-1-x; git push origin feature/abc-2',
        'git push origin feature/abc-1-x && git push --dry-run origin develop',
        "git push origin feature/abc-1-x; echo 'then git push origin develop'",
      ]);

      assert.isTrue(allRefused(refused));
      assert.isTrue(Array.every(Array.take(refused, 2), String.includes('develop, a shared branch')));
      assert.isTrue(noneRefused(passed));
    });
  });

  it.effect('reads { …; }, nohup and exec inside backticks as prose', () => {
    return Effect.gen(function* () {
      const answers = yield* judgeAll(RULE, ON_FEATURE, ['git commit -m "see `{ git push origin develop; }`"', 'git commit -m "see `nohup git push origin develop`"', 'git commit -m "see `exec git push origin develop`"']);

      assert.isTrue(noneRefused(answers));
    });
  });

  it.effect('reads an escaped pipe as no pipe and catches a real pipe; a here-string or a quoted << does not disarm it', () => {
    return Effect.gen(function* () {
      const passed = yield* judge(RULE, ON_FEATURE, bashIn(globalThis.String.raw`echo a \| git push origin develop`));
      const refused = yield* judgeAll(RULE, ON_FEATURE, ['echo a | git push origin develop', 'cat <<< "x" && git push origin develop', 'echo "a << b" && git push origin develop']);

      assert.strictEqual(passed, 'allow');
      assert.isTrue(allRefused(refused));
    });
  });

  it.effect('still refuses develop in a line it cannot read completely, saying so', () => {
    return Effect.gen(function* () {
      const answer = yield* judge(RULE, ON_FEATURE, bashIn('git push origin develop; echo "unterminated'));

      assert.strictEqual(reasonOf(answer), 'Blocked: this push writes to develop, a shared branch. The command line could not be read completely, so it was judged on the part that could.');
    });
  });

  it.effect('fails, for its closed fail mode to refuse, when git gives no answer, naming the read', () => {
    return Effect.gen(function* () {
      const failure = yield* failureWithoutGit(RULE, bashIn('git push origin feature/abc-1-x'));

      assert.isTrue(Predicate.isTagged(failure, 'GitReadFailed'));
      assert.include(failure.message, 'gave no answer: timed out');
    });
  });
});
