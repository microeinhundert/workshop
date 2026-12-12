import { assert, layer } from '@effect/vitest';
import { withEnvironment } from '@microeinhundert/test-kit';
import { Effect, Option } from 'effect';

import { Forge } from '#src/features/forge/model/forge.ts';
import { Tracker } from '#src/features/tracker/model/tracker.ts';
import { callFailureFields, ExternalSetupFailed } from '#src/shared/model/protocol-failures.ts';
import { recordingTracker } from '#tests/helpers/fake-tracker.ts';
import { clonedRepository, GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { bashAfter, handOffRule, issueOf, pullRequestForge, pullRequestOf, stopWith, touchBranch } from '#tests/helpers/hand-off-checks.ts';
import { placedAt } from '#tests/helpers/project-repositories.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { BOARD, pairWorld, status, statusWorld } from '#tests/helpers/status-sync-world.ts';

layer(SESSION_STATE_LAYER)('status-sync silent', (it) => {
  it.effect(
    'no claim: nothing is read',
    () => {
      return Effect.gen(function* () {
        const world = yield* statusWorld({
          touched: false,
        });

        assert.deepStrictEqual([world.decision._tag, world.asked, world.trackerCalls], ['Allow', [], []]);
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a draft request and an issue in flight, a ready one in first review, a merged one with a closed issue owe nothing',
    () => {
      return Effect.gen(function* () {
        const draft = yield* pairWorld(
          {
            draft: true,
          },
          {
            status: status('In Progress'),
          },
        );

        const ready = yield* pairWorld(
          {},
          {
            status: status('in review'),
          },
        );

        const merged = yield* pairWorld(
          {
            base: 'develop',
            state: 'merged',
          },
          {
            status: status('Done', 'done'),
          },
        );

        assert.deepStrictEqual([draft.decision._tag, ready.decision._tag, merged.decision._tag], ['Allow', 'Allow', 'Allow']);
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'an issue ahead of the request is left alone',
    () => {
      return Effect.gen(function* () {
        const world = yield* pairWorld(
          {
            draft: true,
          },
          {
            status: status('Deploying'),
          },
        );

        assert.strictEqual(world.decision._tag, 'Allow');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a merge into an epic branch, a closed request and no request owe nothing',
    () => {
      return Effect.gen(function* () {
        const intoEpic = yield* pairWorld(
          {
            base: 'epic/hap-1-search',
            state: 'merged',
          },
          {
            status: status('In Review'),
          },
        );

        const closed = yield* pairWorld(
          {
            state: 'closed',
          },
          {
            status: status('Next up', 'to_do'),
          },
        );

        const none = yield* statusWorld({
          issues: [
            issueOf('HAP-12', {
              status: status('Next up', 'to_do'),
            }),
          ],
        });

        assert.deepStrictEqual([intoEpic.decision._tag, closed.decision._tag, none.decision._tag, none.trackerCalls], ['Allow', 'Allow', 'Allow', []]);
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'an epic is skipped, and a status no role names, in flight, is left alone',
    () => {
      return Effect.gen(function* () {
        const epic = yield* pairWorld(
          {
            draft: true,
          },
          {
            status: status('Next up', 'to_do'),
            type: Option.some({
              level: 1,
              name: 'Epic',
            }),
          },
        );

        const unnamed = yield* pairWorld(
          {},
          {
            status: status('Blocked'),
          },
        );

        assert.deepStrictEqual([epic.decision._tag, unnamed.decision._tag], ['Allow', 'Allow']);
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a branch the session only edited is never judged, even when its issue lags its pull request',
    () => {
      return Effect.gen(function* () {
        const world = yield* statusWorld({
          editedOnly: true,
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

        assert.deepStrictEqual([world.decision._tag, world.asked, world.trackerCalls], ['Allow', [], []]);
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a tracker that cannot be read fails the check, which fails open',
    () => {
      return Effect.gen(function* () {
        const { root } = yield* clonedRepository();
        const stop = yield* stopWith(root);
        yield* touchBranch(root, 'feature/hap-12-login', stop);

        const { forge } = yield* pullRequestForge({
          'feature/hap-12-login': pullRequestOf('feature/hap-12-login', {
            draft: true,
          }),
        });

        const { tracker } = yield* recordingTracker({
          getIssue: () => {
            return Effect.fail(ExternalSetupFailed.make(callFailureFields('jira', 'get_issue', 'no credentials')));
          },
        });

        const rule = yield* handOffRule('status-sync', BOARD);
        yield* rule.run(bashAfter('git push', root)).pipe(placedAt(root));
        const failure = yield* rule.run(stop).pipe(placedAt(root), Effect.provideService(Forge, forge), Effect.provideService(Tracker, tracker), Effect.flip);

        assert.include(failure.message, 'no credentials');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
