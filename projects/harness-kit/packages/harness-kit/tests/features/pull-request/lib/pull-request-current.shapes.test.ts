import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/test-kit/shared/lib/hermetic-git.ts';
import { writeFiles } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, Option, pipe, String } from 'effect';

import { commitAll, GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { comment, currentAnswer, currentRequest, pushedWork } from '#tests/helpers/pull-request-world.ts';
import { SESSION_STATE_LAYER, withEnvironment } from '#tests/helpers/session-state.ts';
import { blockText } from '#tests/helpers/stop-answers.ts';

layer(SESSION_STATE_LAYER)('pull request current: drafts and branch shapes', (it) => {
  it.effect(
    'a finished draft whose ready verdict names its head blocks with gh pr ready and first review, once',
    () => {
      return Effect.gen(function* () {
        const { head, root } = yield* pushedWork();
        const finish = Option.some(comment(`Checked.\n<!-- harness-finish -->\nready ${pipe(head, String.slice(0, 7))}`));

        const answer = yield* currentAnswer(
          root,
          Option.some(
            currentRequest(head, {
              draft: true,
              finish,
            }),
          ),
        );

        const again = yield* answer.run();

        assert.include(blockText(answer.decision), '#7 is finished but still a draft: gh pr ready 7, then move its issue to first review.');
        assert.strictEqual(again._tag, 'Allow');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'silent finished drafts: a 🚧 verdict, a moved head, a request that is no draft, another author, a verdict off the line after the marker',
    () => {
      return Effect.gen(function* () {
        const { head, root } = yield* pushedWork();
        const short = pipe(head, String.slice(0, 7));

        const finishes = [
          {
            body: `<!-- harness-finish -->\n🚧 ${short}`,
            draft: true,
          },
          {
            body: '<!-- harness-finish -->\nready 0000000',
            draft: true,
          },
          {
            body: `<!-- harness-finish -->\nready ${short}`,
            draft: false,
          },
          {
            author: 'grace',
            body: `<!-- harness-finish -->\nready ${short}`,
            draft: true,
          },
          {
            body: `<!-- harness-finish -->\n\nready ${short}`,
            draft: true,
          },
        ];

        const answers = yield* Effect.forEach(
          finishes,
          (finish) => {
            return Effect.map(
              currentAnswer(
                root,
                Option.some(
                  currentRequest(head, {
                    draft: finish.draft,
                    finish: Option.some(comment(finish.body, finish.author)),
                  }),
                ),
              ),
              (answer) => {
                return answer.decision._tag;
              },
            );
          },
          {
            concurrency: 1,
          },
        );

        assert.deepStrictEqual(answers, ['Allow', 'Allow', 'Allow', 'Allow', 'Allow']);
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a -2 worktree branch is told to push HEAD to the pull request’s head, as a worktree copy of it',
    () => {
      return Effect.gen(function* () {
        const { head, root } = yield* pushedWork('feature/hap-1-x-2');
        yield* writeFiles(root, {
          'more.rb': 'puts 2',
        });
        yield* commitAll(root, 'More', '2026-01-02T10:30:00Z');

        const { asked, decision } = yield* currentAnswer(root, Option.some(currentRequest(head)));

        assert.deepStrictEqual(asked, ['feature/hap-1-x-2', 'feature/hap-1-x']);
        assert.include(blockText(decision), '(feature/hap-1-x-2 is a worktree copy of it): git push origin HEAD:feature/hap-1-x');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'an -onto-release-3-2 branch does not read another copy’s request',
    () => {
      return Effect.gen(function* () {
        const { head, root } = yield* pushedWork('feature/hap-1-x-onto-release-3-2');

        const { asked, decision } = yield* currentAnswer(
          root,
          Option.some(
            currentRequest(head, {
              head: 'feature/hap-1-x-onto-release-3',
            }),
          ),
        );

        assert.deepStrictEqual([asked, decision._tag], [['feature/hap-1-x-onto-release-3-2'], 'Allow']);
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a branch whose upstream is develop is measured against its pull request’s head',
    () => {
      return Effect.gen(function* () {
        const { head, root } = yield* pushedWork();
        yield* git(root, ['branch', '--quiet', '--set-upstream-to=origin/develop']);

        const { decision } = yield* currentAnswer(root, Option.some(currentRequest(head)));

        assert.strictEqual(decision._tag, 'Allow');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a turn that ends on develop still owes the request of the branch it left',
    () => {
      return Effect.gen(function* () {
        const { head, root } = yield* pushedWork();
        yield* writeFiles(root, {
          'more.rb': 'puts 2',
        });
        yield* commitAll(root, 'More', '2026-01-02T10:30:00Z');
        yield* git(root, ['checkout', '--quiet', 'develop']);

        const { decision } = yield* currentAnswer(root, Option.some(currentRequest(head)));

        assert.include(blockText(decision), 'git push origin feature/hap-1-x:feature/hap-1-x');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
