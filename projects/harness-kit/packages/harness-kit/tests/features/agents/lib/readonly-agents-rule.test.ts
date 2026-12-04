import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { readonlyAgentRule } from '#src/features/agents/lib/readonly-agents-rule.ts';
import { ReadonlyAgentOptionsSchema } from '#src/features/agents/model/readonly-agents.ts';
import type { CommandKind } from '#src/features/forge/model/forge-records.ts';
import { Forge } from '#src/features/forge/model/forge.ts';
import { ExternalSetupFailed, ExternalTimedOut, ExternalUnsupported } from '#src/shared/model/protocol-failures.ts';
import { allRefused, bashFromAgentSession, bashFromSubagent, bashIn, guardRule, inOrder, judge, noneRefused, reasonOf, WORK } from '#tests/helpers/command-guards.ts';
import { onBranch } from '#tests/helpers/scripted-git.ts';
import { standInForge } from '#tests/helpers/stand-in-forge.ts';

/**
 * The rule for the `Explore` agent and the stand-in verify agent `harness:verify`.
 */
const RULE = guardRule(ReadonlyAgentOptionsSchema, readonlyAgentRule, {
  agentTypes: ['Explore', 'harness:verify'],
});

/**
 * The stand-in repository.
 */
const REPOSITORIES = {
  [WORK.repository]: onBranch('feature/abc-1-x'),
};

/**
 * The answers to commands run by an agent of the given type.
 */
const asAgent = Effect.fnUntraced(function* (agentType: string, commands: readonly string[]) {
  return yield* inOrder(commands, (command) => {
    return judge(RULE, REPOSITORIES, bashFromSubagent(command, agentType));
  });
});

/**
 * The `gh` writes the reference harness refuses from a read-only agent.
 */
const GH_WRITES = [
  'gh pr ready 12',
  'gh pr ready',
  'gh pr merge --squash',
  'gh pr edit 12 --title x',
  'gh pr close 12',
  'gh pr reopen 12',
  'gh pr comment 12 -b done',
  'gh pr review 12 --approve',
  'gh pr create --draft',
  'gh pr checkout 12',
  'gh api -XPATCH repos/o/r/pulls/12',
  "gh api --method='PUT' repos/o/r/topics",
  'gh api repos/o/r/issues/1/comments -fbody=x',
  'gh api repos/o/r/issues --input body.json',
  'gh api graphql -F query=@file',
  'gh api repos/o/r/pulls/12/reviews/99/events -f event=APPROVE',
  'gh api repos/o/r/pulls/$PR/reviews -f event=APPROVE',
  'gh api -X PUT repos/o/r/pulls/$PR/merge',
];

layer(NodeServices.layer)('readonlyAgentRule', (it) => {
  it.effect('refuses git add, commit and push for both read-only agents', () => {
    return Effect.gen(function* () {
      const commands = ['git add a.txt', 'git commit -m "x"', 'git push', 'git push origin HEAD'];
      const explore = yield* asAgent('Explore', commands);
      const verify = yield* asAgent('harness:verify', commands);

      assert.isTrue(allRefused([...explore, ...verify]));
    });
  });

  it.effect('leaves an agent type that only shares a read-only agent’s bare name alone', () => {
    return Effect.gen(function* () {
      const answers = yield* asAgent('verify', ['git push']);

      assert.isTrue(noneRefused(answers));
    });
  });

  it.effect('refuses a -C target, sudo, zsh -ic and a chained add', () => {
    return Effect.gen(function* () {
      const answers = yield* asAgent('Explore', ['git -C ../other add a.txt', 'sudo git push', "zsh -ic 'git commit -m x'", 'git status && git add a.txt']);

      assert.isTrue(allRefused(answers));
    });
  });

  it.effect('reads a heredoc quoting a push as inert and refuses a real push after it', () => {
    return Effect.gen(function* () {
      const answers = yield* asAgent('Explore', ['cat > notes.md <<EOF\ngit push\nEOF', 'cat > notes.md <<EOF\nnotes\nEOF\ngit push']);

      assert.deepStrictEqual([answers[0], answers[1] === 'allow'], ['allow', false]);
    });
  });

  it.effect('passes reading git commands, another tool and an echo mention', () => {
    return Effect.gen(function* () {
      const answers = yield* asAgent('Explore', ['git status', 'git diff', 'git log', 'git stash list', 'bin/gates --run', "echo 'git push'"]);

      assert.isTrue(noneRefused(answers));
    });
  });

  it.effect('leaves the main session, its commits and pushes included, and another subagent type alone', () => {
    return Effect.gen(function* () {
      const main = yield* inOrder(['git commit -m x', 'git push', 'gh pr ready'], (command) => {
        return judge(RULE, REPOSITORIES, bashIn(command));
      });

      const other = yield* asAgent('general-purpose', ['git push', 'gh pr ready']);

      assert.isTrue(noneRefused([...main, ...other]));
    });
  });

  it.effect('refuses an --agent main thread of a read-only type too, which carries agent_type alone', () => {
    return Effect.gen(function* () {
      const answer = yield* judge(RULE, REPOSITORIES, bashFromAgentSession('git push', 'Explore'));

      assert.notStrictEqual(answer, 'allow');
    });
  });

  it.effect('refuses gh pr verbs that write and gh api calls that write', () => {
    return Effect.gen(function* () {
      const answers = yield* asAgent('Explore', GH_WRITES);

      assert.isTrue(allRefused(answers));
    });
  });

  it.effect('refuses gh pr ready after an echo and inside zsh -ic', () => {
    return Effect.gen(function* () {
      const answers = yield* asAgent('Explore', ['echo ok && gh pr ready', "zsh -ic 'gh pr ready'"]);

      assert.isTrue(allRefused(answers));
    });
  });

  it.effect('refuses -X PATCH with a field, --method DELETE and a field alone', () => {
    return Effect.gen(function* () {
      const answers = yield* asAgent('Explore', ['gh api -X PATCH repos/o/r/pulls/1 -f title=x', 'gh api --method DELETE repos/o/r/labels/bug', 'gh api repos/o/r/issues/1/comments -f body=x']);

      assert.isTrue(allRefused(answers));
    });
  });

  it.effect('refuses a read followed by a PATCH, and gh pr view && gh pr ready', () => {
    return Effect.gen(function* () {
      const answers = yield* asAgent('Explore', ['gh api repos/o/r/pulls/1 && gh api -X PATCH repos/o/r/pulls/1 -f title=x', 'gh pr view && gh pr ready']);

      assert.isTrue(allRefused(answers));
    });
  });

  it.effect('refuses verbs behind -R and --repo, and options without a verb', () => {
    return Effect.gen(function* () {
      const answers = yield* asAgent('Explore', ['gh pr -R o/r ready', 'gh pr --repo=o/r ready', 'gh pr --repo o/r merge', 'gh pr -R ready']);

      assert.isTrue(allRefused(answers));
    });
  });

  it.effect('refuses a field that mentions graphql and a header that does', () => {
    return Effect.gen(function* () {
      const answers = yield* asAgent('Explore', ["gh api repos/o/r/issues/1/comments -f body='fix graphql bug'", 'gh api -H "X: graphql" repos/o/r/issues/1/comments -f body=x']);

      assert.isTrue(allRefused(answers));
    });
  });

  it.effect('refuses a graphql mutation', () => {
    return Effect.gen(function* () {
      const answers = yield* asAgent('Explore', ["gh api graphql -f query='mutation { addComment(input: {}) { clientMutationId } }'"]);

      assert.isTrue(allRefused(answers));
    });
  });

  it.effect('passes gh pr reads, also behind -R', () => {
    return Effect.gen(function* () {
      const answers = yield* asAgent('Explore', ['gh pr view', 'gh pr diff', 'gh pr checks', 'gh pr list', 'gh pr status', 'gh pr -R o/r view']);

      assert.isTrue(noneRefused(answers));
    });
  });

  it.effect('passes gh api reads: a path, a GET with a field and a graphql query', () => {
    return Effect.gen(function* () {
      const answers = yield* asAgent('Explore', ['gh api repos/o/r/pulls', 'gh api -X GET repos/o/r/pulls -f per_page=100', "gh api graphql -f query='query { viewer { login } }'"]);

      assert.isTrue(noneRefused(answers));
    });
  });

  it.effect('passes an echo mention and a pr view followed by an api GET', () => {
    return Effect.gen(function* () {
      const answers = yield* asAgent('Explore', ["echo 'gh pr ready'", 'gh pr view && gh api -X GET repos/o/r/pulls']);

      assert.isTrue(noneRefused(answers));
    });
  });

  it.effect('names the verb and the agent and asks to report the block rather than route around it', () => {
    return Effect.gen(function* () {
      const [answer] = yield* asAgent('Explore', ['git push origin HEAD']);

      assert.strictEqual(reasonOf(answer ?? ''), 'Blocked: git push from the Explore agent, which only reads.');
      assert.include(answer, 'report the block in your own output');
    });
  });

  it.effect('asks the configured forge to classify a command, and refuses when it cannot', () => {
    return Effect.gen(function* () {
      const merging = standInForge({
        classifyCommand: () => {
          return Effect.succeed<{
            readonly kind: CommandKind;
          }>({
            kind: 'merge',
          });
        },
      });

      const answer = yield* judge(RULE, REPOSITORIES, bashFromSubagent('tea pulls merge 3', 'Explore')).pipe(Effect.provideService(Forge, merging));

      const timingOut = standInForge({
        classifyCommand: () => {
          return Effect.fail(
            ExternalTimedOut.make({
              adapter: './forge',
              message: './forge classify_command: no answer within 10 seconds',
              operation: 'classify_command',
            }),
          );
        },
      });

      const failing = yield* judge(RULE, REPOSITORIES, bashFromSubagent('ls', 'Explore')).pipe(Effect.provideService(Forge, timingOut));

      assert.isTrue(allRefused([answer]));
      assert.strictEqual(reasonOf(failing), 'Blocked: ls from the Explore agent, which only reads.');
    });
  });

  it.effect('reads commands as GitHub’s CLI does when no forge adapter is configured or the forge does not classify', () => {
    return Effect.gen(function* () {
      const unconfigured = standInForge({
        classifyCommand: () => {
          return Effect.fail(
            ExternalSetupFailed.make({
              adapter: 'forge',
              message: 'forge classify_command: no forge adapter is configured',
              operation: 'classify_command',
            }),
          );
        },
      });

      const unsupported = standInForge({
        classifyCommand: () => {
          return Effect.fail(
            ExternalUnsupported.make({
              adapter: './forge',
              message: './forge classify_command: unsupported',
              operation: 'classify_command',
            }),
          );
        },
      });

      const answers = yield* inOrder([unconfigured, unsupported], (forge) => {
        return Effect.provideService(asAgent('Explore', ['ls', 'gh pr view 3', 'gh pr ready 3']), Forge, forge);
      });

      assert.deepStrictEqual(
        Array.map(answers, (forForge) => {
          return Array.map(forForge, (answer) => {
            return answer === 'allow';
          });
        }),
        [
          [true, true, false],
          [true, true, false],
        ],
      );
    });
  });
});
