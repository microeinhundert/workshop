import { assert, layer } from '@effect/vitest';
import { withEnvironment } from '@microeinhundert/test-kit';
import { Effect, pipe, String } from 'effect';

import { GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { bashBefore, issueOf, pullRequestOf } from '#tests/helpers/hand-off-checks.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { BOARD, pairWorld, status, statusWorld } from '#tests/helpers/status-sync-world.ts';
import { blockText } from '#tests/helpers/stop-answers.ts';

layer(SESSION_STATE_LAYER)('status-sync blocking', (it) => {
  it.effect(
    'a draft request and an issue still in pre-work blocks with the in-flight status, and the same state never blocks twice',
    () => {
      return Effect.gen(function* () {
        const world = yield* pairWorld(
          {
            draft: true,
          },
          {
            status: status('Next up', 'to_do'),
          },
        );

        const again = yield* world.run(world.stop);

        assert.strictEqual(world.decision._tag, 'BlockStop');
        assert.include(blockText(world.decision), 'Pull request #7 is open as a draft, and HAP-12 still reads `Next up`');
        assert.include(blockText(world.decision), 'harness-kit tracker transition HAP-12 "In Progress"');
        assert.include(blockText(world.decision), 'say why in your hand-off');
        assert.strictEqual(again._tag, 'Allow');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a ready request and an issue in flight belongs in first review; a request back in draft takes the issue back in flight',
    () => {
      return Effect.gen(function* () {
        const ready = yield* pairWorld(
          {},
          {
            status: status('In Progress'),
          },
        );

        const backInDraft = yield* pairWorld(
          {
            draft: true,
          },
          {
            status: status('In Review'),
          },
        );

        assert.include(blockText(ready.decision), 'is open and ready for review, and HAP-12 still reads `In Progress`; it belongs in the first_review role, `In Review`');
        assert.include(blockText(backInDraft.decision), 'harness-kit tracker transition HAP-12 "In Progress"');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a merged request and an issue in first review belongs in the deploy queue; a status no role names, not started, is behind',
    () => {
      return Effect.gen(function* () {
        const merged = yield* pairWorld(
          {
            base: 'develop',
            state: 'merged',
          },
          {
            status: status('In Review'),
          },
        );

        const selected = yield* pairWorld(
          {
            draft: true,
          },
          {
            status: status('Selected', 'to_do'),
          },
        );

        assert.include(blockText(merged.decision), 'is merged into `develop`');
        assert.include(blockText(merged.decision), 'harness-kit tracker transition HAP-12 "Deploying"');
        assert.include(blockText(selected.decision), 'harness-kit tracker transition HAP-12 "In Progress"');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a turn that merged and ended on develop still owes the deploy-queue move',
    () => {
      return Effect.gen(function* () {
        const branch = 'feature/hap-12-login';

        const world = yield* statusWorld({
          calls: (root) => {
            return [bashBefore('gh pr merge 7 --delete-branch', root)];
          },
          endOn: 'main',
          issues: [
            issueOf('HAP-12', {
              status: status('In Review'),
            }),
          ],
          pullRequests: {
            [branch]: pullRequestOf(branch, {
              state: 'merged',
            }),
          },
          touched: false,
        });

        assert.include(blockText(world.decision), 'harness-kit tracker transition HAP-12 "Deploying"');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a -2 worktree branch answers for the request on the name without the suffix',
    () => {
      return Effect.gen(function* () {
        const world = yield* statusWorld({
          branch: 'feature/hap-12-login-2',
          issues: [
            issueOf('HAP-12', {
              status: status('Next up', 'to_do'),
            }),
          ],
          pullRequests: {
            'feature/hap-12-login': pullRequestOf('feature/hap-12-login', {
              draft: true,
            }),
          },
        });

        assert.deepStrictEqual(world.asked, ['feature/hap-12-login-2', 'feature/hap-12-login']);
        assert.include(blockText(world.decision), 'harness-kit tracker transition HAP-12 "In Progress"');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'two worktrees of one issue answer once',
    () => {
      return Effect.gen(function* () {
        const world = yield* statusWorld({
          copies: ['feature/hap-12-login-2'],
          issues: [
            issueOf('HAP-12', {
              status: status('Next up', 'to_do'),
            }),
          ],
          pullRequests: {
            'feature/hap-12-login': pullRequestOf('feature/hap-12-login', {
              draft: true,
            }),
          },
        });

        const decision = world.decision;

        assert.strictEqual(pipe(blockText(decision), String.split('HAP-12 still reads')).length, 2);
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a board whose roles read none, and a board with no roles, owe nothing',
    () => {
      return Effect.gen(function* () {
        const branch = 'feature/fb-3-copy';

        const pullRequests = {
          [branch]: pullRequestOf(branch, {
            draft: true,
          }),
        };

        const issues = [
          issueOf('FB-3', {
            status: status('Backlog', 'to_do'),
          }),
        ];

        const switchedOff = yield* statusWorld({
          branch,
          issues,
          options: {
            ...BOARD,
            projects: {
              FB: {
                roles: [
                  {
                    role: 'in_flight',
                    status: null,
                  },
                ],
              },
            },
          },
          pullRequests,
        });

        const unconfigured = yield* statusWorld({
          branch,
          issues,
          options: {
            roles: [],
          },
          pullRequests,
        });

        assert.deepStrictEqual([switchedOff.decision._tag, unconfigured.decision._tag], ['Allow', 'Allow']);
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
