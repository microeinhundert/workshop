import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/git/testing';
import { withEnvironment, writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, Option } from 'effect';

import { ThreadIdSchema } from '#src/features/forge/model/forge-records.ts';
import { Forge } from '#src/features/forge/model/forge.ts';
import { sessionTouches } from '#src/features/session/lib/touches.ts';
import { callFailureFields, ExternalSetupFailed } from '#src/shared/model/protocol-failures.ts';
import { clonedRepository, commitAll, GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { bashAfter, handOffRule, stopWith } from '#tests/helpers/hand-off-checks.ts';
import { placedAt } from '#tests/helpers/project-repositories.ts';
import { BRANCH, comment, CURRENT, currentAnswer, currentRequest, pushedWork, thread } from '#tests/helpers/pull-request-world.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { standInForge } from '#tests/helpers/stand-in-forge.ts';
import { blockText } from '#tests/helpers/stop-answers.ts';

layer(SESSION_STATE_LAYER)('pull request current', (it) => {
  it.effect(
    'a push records a claim and a second command on the same branch adds none; recording asks the forge nothing',
    () => {
      return Effect.gen(function* () {
        const { root } = yield* clonedRepository();
        yield* git(root, ['checkout', '--quiet', '-b', BRANCH]);

        const { recorded, stop } = yield* currentAnswer(root, Option.none(), [bashAfter('git push -u origin HEAD', root), bashAfter('git push', root)]);

        assert.deepStrictEqual([(yield* sessionTouches(stop)).length, recorded], [1, []]);
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'git log and a backticked mention record nothing; a merge records',
    () => {
      return Effect.gen(function* () {
        const { root } = yield* clonedRepository();
        yield* git(root, ['checkout', '--quiet', '-b', BRANCH]);

        const read = yield* currentAnswer(root, Option.none(), [bashAfter('git log --oneline', root), bashAfter('echo "run `git push` later"', root)]);
        const touchesAfterRead = (yield* sessionTouches(read.stop)).length;
        const merged = yield* currentAnswer(root, Option.none(), [bashAfter('git merge origin/main', root)]);

        assert.deepStrictEqual([touchesAfterRead, (yield* sessionTouches(merged.stop)).length], [0, 1]);
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'silent: no claim asks nothing; a fresh body, a thread answered open, a resolved thread and a merged request owe nothing',
    () => {
      return Effect.gen(function* () {
        const { root: untouched } = yield* clonedRepository();
        const noClaim = yield* currentAnswer(untouched, Option.none());

        const { head, root } = yield* pushedWork();
        const fresh = yield* currentAnswer(root, Option.some(currentRequest(head)));

        const answeredOpen = yield* currentAnswer(
          root,
          Option.some(
            currentRequest(head, {
              threads: [thread([comment('Why?'), comment('Kept on purpose.\n<!-- harness-thread: open -->')])],
            }),
          ),
        );

        const resolved = yield* currentAnswer(
          root,
          Option.some(
            currentRequest(head, {
              threads: [
                thread([comment('Why?')], {
                  resolved: true,
                }),
              ],
            }),
          ),
        );

        const merged = yield* currentAnswer(
          root,
          Option.some(
            currentRequest(head, {
              editedAt: Option.none(),
              state: 'merged',
            }),
          ),
        );

        assert.deepStrictEqual(noClaim.asked, []);
        assert.deepStrictEqual(
          Array.map([fresh, answeredOpen, resolved, merged], (answer) => {
            return answer.decision._tag;
          }),
          ['Allow', 'Allow', 'Allow', 'Allow'],
        );
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a stale body blocks, and is silent on the repeat',
    () => {
      return Effect.gen(function* () {
        const { head, root } = yield* pushedWork();

        const answer = yield* currentAnswer(
          root,
          Option.some(
            currentRequest(head, {
              createdAt: '2026-01-02T09:00:00Z',
              editedAt: Option.none(),
            }),
          ),
        );

        const again = yield* answer.run();

        assert.include(blockText(answer.decision), 'The body of #7 predates its newest commit: bring it up to date with gh pr edit 7 --body-file <file>.');
        assert.strictEqual(again._tag, 'Allow');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'an unanswered thread is listed as unanswered with its place and URL; a fixed but unresolved one as unresolved',
    () => {
      return Effect.gen(function* () {
        const { head, root } = yield* pushedWork();

        const unanswered = yield* currentAnswer(
          root,
          Option.some(
            currentRequest(head, {
              threads: [thread([comment('Why?')])],
            }),
          ),
        );

        const fixed = yield* currentAnswer(
          root,
          Option.some(
            currentRequest(head, {
              threads: [
                thread([comment('Why?'), comment('Done.\n<!-- harness-thread: fixed -->')], {
                  id: ThreadIdSchema.make('t2'),
                }),
              ],
            }),
          ),
        );

        assert.include(blockText(unanswered.decision), '  unanswered  app.rb:3  https://github.com/team/app/pull/7#discussion_r1');
        assert.include(blockText(fixed.decision), '  unresolved  app.rb:3');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'an unpushed commit blocks with how many and the push to the pull request’s head',
    () => {
      return Effect.gen(function* () {
        const { head, root } = yield* pushedWork();
        yield* writeFiles(root, {
          'more.rb': 'puts 2',
        });
        yield* commitAll(root, 'More', '2026-01-02T10:30:00Z');

        const { decision } = yield* currentAnswer(root, Option.some(currentRequest(head)));

        assert.include(blockText(decision), '1 commit(s) ahead of pull request #7: git push origin HEAD:refs/heads/feature/hap-1-x');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'hostile data: a fork’s pull request is ignored; a control character in a path is marked, and a URL off the forge or with a change of direction in it dropped',
    () => {
      return Effect.gen(function* () {
        const { head, root } = yield* pushedWork();
        yield* writeFiles(root, {
          'more.rb': 'puts 2',
        });
        yield* commitAll(root, 'More', '2026-01-02T10:30:00Z');

        const fork = yield* currentAnswer(
          root,
          Option.some(
            currentRequest(head, {
              fork: true,
            }),
          ),
        );

        const hostile = yield* currentAnswer(
          root,
          Option.some(
            currentRequest(head, {
              threads: [
                thread([comment('Why?', 'ada', 'https://evil.example/x')], {
                  path: 'app\u001B[2J.rb',
                }),
                thread([comment('Why?', 'ada', 'https://github.com/microeinhundert/shop/pull/7#\u202Er1')], {
                  path: 'lib.rb',
                }),
              ],
            }),
          ),
        );

        assert.strictEqual(fork.decision._tag, 'Allow');
        assert.include(blockText(hostile.decision), '  unanswered  app\uFFFD[2J.rb:3\n  unanswered  lib.rb:3\n');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a forge that cannot be asked fails the check, which fails open',
    () => {
      return Effect.gen(function* () {
        const { root } = yield* pushedWork();
        const stop = yield* stopWith(root);
        const rule = yield* handOffRule('pull-request', CURRENT);

        const forge = standInForge({
          prGet: () => {
            return Effect.fail(ExternalSetupFailed.make(callFailureFields('gh', 'pr_get', 'gh is not installed')));
          },
        });

        const failure = yield* rule.run(stop).pipe(placedAt(root), Effect.provideService(Forge, forge), Effect.flip);

        assert.include(failure.message, 'gh is not installed');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
