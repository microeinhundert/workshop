import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { forgeGuardRule } from '#src/features/forge/lib/forge-guard-rule.ts';
import { ForgeGuardOptionsSchema } from '#src/features/forge/model/forge-guard.ts';
import { allRefused, bashIn, guardRule, inOrder, judge, noneRefused, reasonOf } from '#tests/helpers/command-guards.ts';

/**
 * The rule with the default options: merges, approvals and unreadable commands are refused.
 */
const RULE = guardRule(ForgeGuardOptionsSchema, forgeGuardRule, {});

/**
 * The answers to the given commands.
 */
const answersTo = Effect.fnUntraced(function* (commands: readonly string[]) {
  return yield* inOrder(commands, (command) => {
    return judge(RULE, {}, bashIn(command));
  });
});

layer(NodeServices.layer)('forgeGuardRule', (it) => {
  it.effect('refuses a merge behind a variable, sudo and zsh -ic', () => {
    return Effect.gen(function* () {
      const answers = yield* answersTo(['GH_REPO=team/app gh pr merge 12', 'sudo gh pr merge 12', "zsh -ic 'gh pr merge 12'"]);

      assert.isTrue(allRefused(answers));
    });
  });

  it.effect('refuses a merge on line two and after a heredoc', () => {
    return Effect.gen(function* () {
      const answers = yield* answersTo(['gh pr view 12\ngh pr merge 12', 'cat > notes.md <<EOF\nnotes\nEOF\ngh pr merge 12']);

      assert.isTrue(allRefused(answers));
    });
  });

  it.effect('refuses an approval on a continuation line', () => {
    return Effect.gen(function* () {
      const answers = yield* answersTo(['gh pr review 12 \\\n  --approve']);

      assert.isTrue(allRefused(answers));
    });
  });

  it.effect('refuses an approval after a body that holds a separator, and a cluster -ab', () => {
    return Effect.gen(function* () {
      const answers = yield* answersTo(['gh pr review 12 --body "fine; ship it" --approve', 'gh pr review 12 -ab "ok"']);

      assert.isTrue(allRefused(answers));
    });
  });

  it.effect('refuses an approval of a pull request a substitution names', () => {
    return Effect.gen(function* () {
      const answers = yield* answersTo(['gh pr review "$(gh pr view --json number -q .number)" --approve']);

      assert.isTrue(allRefused(answers));
    });
  });

  it.effect('refuses an approval by review events and a merge or review with a variable pull request number', () => {
    return Effect.gen(function* () {
      const answers = yield* answersTo([
        'gh api repos/o/r/pulls/12/reviews/99/events -f event=APPROVE',
        'gh api repos/o/r/pulls/$PR/reviews -f event=APPROVE',
        'gh api repos/o/r/pulls/$PR/reviews/$ID/events -f event=$EVENT',
        'gh api -X PUT repos/o/r/pulls/$PR/merge',
      ]);

      assert.isTrue(allRefused(answers));
    });
  });

  it.effect('refuses REST merges with a quoted method, a trailing slash and a clustered -X', () => {
    return Effect.gen(function* () {
      const answers = yield* answersTo(['gh api -X "PUT" repos/o/r/pulls/12/merge', 'gh api -X PUT repos/o/r/pulls/12/merge/', 'gh api -iX PUT repos/o/r/pulls/12/merge']);

      assert.isTrue(allRefused(answers));
    });
  });

  it.effect('refuses /graphql, a mutation from an expansion and a review event from an expansion', () => {
    return Effect.gen(function* () {
      const answers = yield* answersTo(["gh api /graphql -f query='mutation { mergePullRequest(input: {}) { clientMutationId } }'", 'gh api graphql -f query="mutation $Q"', 'gh api repos/o/r/pulls/12/reviews -f event=$EVENT']);

      assert.isTrue(allRefused(answers));
    });
  });

  it.effect('passes pr create, view, list, checks and diff', () => {
    return Effect.gen(function* () {
      const answers = yield* answersTo(['gh pr create --fill', 'gh pr view 12', 'gh pr list', 'gh pr checks 12', 'gh pr diff 12']);

      assert.isTrue(noneRefused(answers));
    });
  });

  it.effect('passes reviews that comment or request changes, bodies that mention -a or --approve included', () => {
    return Effect.gen(function* () {
      const answers = yield* answersTo(['gh pr review 12 --comment -b "looks fine"', 'gh pr review 12 --request-changes -b "-a"', 'gh pr review 12 --comment --body "--approve once fixed"', 'gh pr review 12 --request-changes -b --approve']);

      assert.isTrue(noneRefused(answers));
    });
  });

  it.effect('passes a GET on a merge path and a reviews read with --jq', () => {
    return Effect.gen(function* () {
      const answers = yield* answersTo(['gh api repos/o/r/pulls/12/merge', "gh api repos/o/r/pulls/12/reviews --jq '.[].state'"]);

      assert.isTrue(noneRefused(answers));
    });
  });

  it.effect('passes a reply to a review comment', () => {
    return Effect.gen(function* () {
      const answers = yield* answersTo(['gh api repos/o/r/pulls/12/comments/34/replies -f body=done']);

      assert.isTrue(noneRefused(answers));
    });
  });

  it.effect('passes a POST of a pull request whose head names merge', () => {
    return Effect.gen(function* () {
      const answers = yield* answersTo(['gh api -X POST repos/o/r/pulls -f head=feature/merge -f base=main -f title=x']);

      assert.isTrue(noneRefused(answers));
    });
  });

  it.effect('passes an issue comment that mentions APPROVE and a COMMENT review', () => {
    return Effect.gen(function* () {
      const answers = yield* answersTo(['gh api repos/o/r/issues/12/comments -f body=APPROVE', 'gh api repos/o/r/pulls/12/reviews -f event=COMMENT -f body=x']);

      assert.isTrue(noneRefused(answers));
    });
  });

  it.effect('passes merge-upstream', () => {
    return Effect.gen(function* () {
      const answers = yield* answersTo(['gh api -X POST repos/o/r/merge-upstream -f branch=main']);

      assert.isTrue(noneRefused(answers));
    });
  });

  it.effect('passes graphql reads, one with a $number variable included', () => {
    return Effect.gen(function* () {
      const answers = yield* answersTo(["gh api graphql -f query='query { viewer { login } }'", 'gh api graphql -F number=12 -f query=\'query($number: Int!) { repository(owner: "o", name: "r") { pullRequest(number: $number) { title } } }\'']);

      assert.isTrue(noneRefused(answers));
    });
  });

  it.effect('passes -X GET with a field', () => {
    return Effect.gen(function* () {
      const answers = yield* answersTo(['gh api -X GET repos/o/r/pulls -f per_page=100']);

      assert.isTrue(noneRefused(answers));
    });
  });

  it.effect('passes git merge, a commit message, an echo and a heredoc commit body that mention a merge', () => {
    return Effect.gen(function* () {
      const answers = yield* answersTo(['git merge feature/x', 'git commit -m "gh pr merge"', "echo 'gh pr merge 12'", 'git commit -F - <<EOF\ngh pr merge 12\nEOF']);

      assert.isTrue(noneRefused(answers));
    });
  });

  it.effect('says what the command would do and that a person merges', () => {
    return Effect.gen(function* () {
      const [answer] = yield* answersTo(['gh pr merge 12']);

      assert.strictEqual(reasonOf(answer ?? ''), 'Blocked by the forge guard: this command would merge a pull request, which only a person does here.');
    });
  });

  it.effect('still refuses a merge and an approval after a quoted body in lines it cannot read completely, and passes a read', () => {
    return Effect.gen(function* () {
      const refused = yield* answersTo(['gh pr merge 12; echo "unterminated', 'gh pr review 12 --body "fine; ship it" --approve; echo "unterminated']);
      const read = yield* answersTo(['gh pr view 12; echo "unterminated']);

      assert.isTrue(allRefused(refused));
      assert.isTrue(noneRefused(read));
    });
  });
});
