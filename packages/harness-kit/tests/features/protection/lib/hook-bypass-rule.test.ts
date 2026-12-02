import { assert, layer } from '@effect/vitest';
import type { FileTree } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect } from 'effect';

import { answerTo, bashIn, EMPTY_CONFIG, projectPolicies, protectedProject, refusals, refuses, type SessionVariables } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The marker of a husky repository.
 */
const HUSKY_FILES = {
  '.husky/pre-commit': 'npm test\n',
};

/**
 * The Policies of a stand-in project and its root, with the given files and session environment.
 */
const policiesOf = Effect.fnUntraced(function* (files: FileTree = {}, variables: SessionVariables = {}) {
  const project = yield* protectedProject(EMPTY_CONFIG, files);
  const list = yield* projectPolicies(project, variables);

  return {
    list,
    root: project.root,
  };
});

layer(SESSION_STATE_LAYER)('hook-bypass', (it) => {
  it.effect('refuses --no-verify, -n, -nm, -an, --amend --no-verify and -C ., also after git add &&', () => {
    return Effect.gen(function* () {
      const { list, root } = yield* policiesOf();

      const commands = [
        "git commit --no-verify -m 'wip'",
        "git commit -n -m 'wip'",
        "git commit -nm 'wip'",
        "git commit -an -m 'wip'",
        'git commit --amend --no-verify',
        "git -C . commit --no-verify -m 'wip'",
        "git add . && git commit --no-verify -m 'wip'",
        'git push --no-verify',
        'git merge --no-verify feature',
      ];

      const actual1 = yield* refusals(list, root, commands);

      assert.deepStrictEqual(actual1, Array.replicate(true, commands.length));
    });
  });

  it.effect('refuses a hooks path with any value or case: -c core.hooksPath=.husky, -ccore…, a quoted value with spaces and --config-env', () => {
    return Effect.gen(function* () {
      const { list, root } = yield* policiesOf();

      const commands = [
        "git -c core.hooksPath=.husky commit -m 'wip'",
        "git -ccore.hookspath=/dev/null commit -m 'wip'",
        "git -c 'core.hooksPath=/tmp/no hooks' commit -m 'wip'",
        "git --config-env=core.hooksPath=EMPTY commit -m 'wip'",
        "git --config-env core.HooksPath=EMPTY commit -m 'wip'",
      ];

      const actual2 = yield* refusals(list, root, commands);

      assert.deepStrictEqual(actual2, Array.replicate(true, commands.length));
    });
  });

  it.effect('refuses the config route in a line that commits, git config set --global core.hooksPath included', () => {
    return Effect.gen(function* () {
      const { list, root } = yield* policiesOf();
      const commands = ["git config core.hooksPath /dev/null && git commit -m 'wip'", "git config set --global core.hooksPath /tmp/none; git commit -m 'wip'", "git config --local core.hooksPath x && git commit -m 'wip'"];
      const answer = yield* answerTo(list, bashIn(root, "git config core.hooksPath /dev/null && git commit -m 'wip'"));

      const actual3 = yield* refusals(list, root, commands);

      assert.deepStrictEqual(actual3, Array.replicate(true, commands.length));
      assert.include(answer, 'git config --unset core.hooksPath');
    });
  });

  it.effect('refuses a bypass inside zsh -ic, sh -c and bash -lc', () => {
    return Effect.gen(function* () {
      const { list, root } = yield* policiesOf();
      const commands = ["zsh -ic 'git commit --no-verify -m wip'", 'sh -c "git commit --no-verify -m wip"', "bash -lc 'git commit -n -m wip'"];

      const actual4 = yield* refusals(list, root, commands);

      assert.deepStrictEqual(actual4, Array.replicate(true, commands.length));
    });
  });

  it.effect("refuses -m 'wip' '--no-verify'", () => {
    return Effect.gen(function* () {
      const { list, root } = yield* policiesOf();

      const actual5 = yield* refusals(list, root, ["git commit -m 'wip' '--no-verify'"]);

      assert.deepStrictEqual(actual5, [true]);
    });
  });

  it.effect('refuses a heredoc commit followed by --amend --no-verify, and a here-string followed by --no-verify', () => {
    return Effect.gen(function* () {
      const { list, root } = yield* policiesOf();
      const commands = ["git commit -F - <<'EOF'\nmessage\nEOF\ngit commit --amend --no-verify", "git commit -F - <<< 'message' --no-verify"];

      const actual6 = yield* refusals(list, root, commands);

      assert.deepStrictEqual(actual6, Array.replicate(true, commands.length));
    });
  });

  it.effect('matches --no-verify and the -c hooks path in the raw text of a command it cannot parse, saying so', () => {
    return Effect.gen(function* () {
      const { list, root } = yield* policiesOf();
      const noVerify = yield* answerTo(list, bashIn(root, 'git commit -m "wip --no-verify'));
      const hooksPath = yield* refuses(list, bashIn(root, 'git commit -m "wip -c core.hooksPath=x'));

      assert.include(noVerify, 'harness-kit could not parse the command completely and matched its raw text');
      assert.isTrue(hooksPath);
    });
  });

  it.effect('lets -c user.name, -c core.pager on log, a hooks path on status or log, and one on a command before && git commit through', () => {
    return Effect.gen(function* () {
      const { list, root } = yield* policiesOf();
      const commands = ["git -c user.name=Agent commit -m 'wip'", 'git -c core.pager=cat log', 'git -c core.hooksPath=x status', 'git -c core.hooksPath=x log', "git -c core.hooksPath=x status && git commit -m 'wip'"];

      const actual7 = yield* refusals(list, root, commands);

      assert.deepStrictEqual(actual7, Array.replicate(false, commands.length));
    });
  });

  it.effect('lets config --get, --unset, get, unset, config user.name and a hooks-path config without a commit through', () => {
    return Effect.gen(function* () {
      const { list, root } = yield* policiesOf();

      const commands = [
        "git config --get core.hooksPath && git commit -m 'wip'",
        "git config --unset core.hooksPath && git commit -m 'wip'",
        "git config get core.hooksPath && git commit -m 'wip'",
        "git config unset core.hooksPath && git commit -m 'wip'",
        "git config user.name Agent && git commit -m 'wip'",
        'git config core.hooksPath .husky',
      ];

      const actual8 = yield* refusals(list, root, commands);

      assert.deepStrictEqual(actual8, Array.replicate(false, commands.length));
    });
  });

  it.effect('refuses HUSKY=0 before a commit, an exported HUSKY=0 and one the session started with, in a husky repository', () => {
    return Effect.gen(function* () {
      const { list, root } = yield* policiesOf(HUSKY_FILES);

      const inherited = yield* policiesOf(HUSKY_FILES, {
        HUSKY: '0',
      });

      const commands = ["HUSKY=0 git commit -m 'wip'", "export HUSKY=0 && git commit -m 'wip'", "export PATH=/usr/bin HUSKY=0; git commit -m 'wip'"];
      const unsetAnswer = yield* answerTo(inherited.list, bashIn(inherited.root, "git commit -m 'wip'"));

      const actual9 = yield* refusals(list, root, commands);

      assert.deepStrictEqual(actual9, Array.replicate(true, commands.length));
      assert.include(unsetAnswer, 'Run unset HUSKY first');
    });
  });

  it.effect('lets HUSKY=0 in a repository without husky, before another command than the commit, and HUSKY=1 in the environment through', () => {
    return Effect.gen(function* () {
      const plain = yield* policiesOf();

      const husky = yield* policiesOf(HUSKY_FILES, {
        HUSKY: '1',
      });

      const outside = yield* refusals(plain.list, plain.root, ["HUSKY=0 git commit -m 'wip'"]);
      const inside = yield* refusals(husky.list, husky.root, ["HUSKY=0 pnpm install && git commit -m 'wip'", "export PATH=/usr/bin && HUSKY=0 pnpm i && git commit -m 'wip'", "git commit -m 'wip'"]);

      assert.deepStrictEqual([...outside, ...inside], Array.replicate(false, 4));
    });
  });

  it.effect('lets messages that quote a route through: single, double, -am, --amend -m, -m attached, --message=, escaped, multi-line, ANSI-C and spliced', () => {
    return Effect.gen(function* () {
      const { list, root } = yield* policiesOf();

      const commands = [
        "git commit -m 'never use --no-verify'",
        'git commit -m "never use --no-verify"',
        "git commit -am 'drop -c core.hooksPath=x'",
        "git commit --amend -m 'about HUSKY=0'",
        "git commit -m'--no-verify is banned'",
        'git commit --message="--no-verify is banned"',
        String.raw`git commit -m "say \"--no-verify\" never"`,
        "git commit -m 'line one\n--no-verify on line two'",
        String.raw`git commit -m $'tab\t--no-verify'`,
        String.raw`git commit -m 'it'\''s --no-verify'`,
      ];

      const actual10 = yield* refusals(list, root, commands);

      assert.deepStrictEqual(actual10, Array.replicate(false, commands.length));
    });
  });

  it.effect('lets backticked prose, grep, rg and echo mentions and a heredoc message through', () => {
    return Effect.gen(function* () {
      const { list, root } = yield* policiesOf();
      const commands = ['git commit -m "docs: explain `--no-verify`"', 'grep -rn -- "--no-verify" docs', "rg 'core.hooksPath' .", 'echo "git commit --no-verify"', "git commit -F - <<'EOF'\nNever run git commit --no-verify.\nEOF"];

      const actual11 = yield* refusals(list, root, commands);

      assert.deepStrictEqual(actual11, Array.replicate(false, commands.length));
    });
  });

  it.effect('a configuration switches a route off, and an extending one may not', () => {
    return Effect.gen(function* () {
      const loosened = yield* protectedProject({
        policies: [
          {
            id: 'hook-bypass',
            options: {
              noVerify: false,
            },
            use: 'hook-bypass',
          },
        ],
      });

      const extending = yield* protectedProject(
        {
          extend: 'central/harness.config.json',
          policies: [
            {
              id: 'hook-bypass',
              options: {
                disableEnvs: [],
              },
              use: 'hook-bypass',
            },
          ],
        },
        {
          'central/harness.config.json': EMPTY_CONFIG,
        },
      );

      const loosenedList = yield* projectPolicies(loosened);
      const extendingList = yield* projectPolicies(extending);

      const loosenedRefusals = yield* refusals(loosenedList, loosened.root, ["git commit --no-verify -m 'wip'", "git -c core.hooksPath=x commit -m 'wip'"]);
      const extendingAnswer = yield* answerTo(extendingList, bashIn(extending.root, 'touch notes.txt'));

      assert.deepStrictEqual(loosenedRefusals, [false, true]);
      assert.include(extendingAnswer, 'Policy hook-bypass no longer refuses HUSKY=0 (disableEnvs)');
    });
  });
});
