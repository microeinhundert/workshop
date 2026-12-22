import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/git/testing';
import { withEnvironment } from '@microeinhundert/test-kit';
import { Effect } from 'effect';

import { Forge } from '#src/features/forge/model/forge.ts';
import { makeProjectResolver } from '#src/features/project/lib/configured-resolver.ts';
import { PolicyRoot } from '#src/features/project/model/policy-root.ts';
import { ProjectResolver } from '#src/features/project/model/project-resolver.ts';
import { recordTouch } from '#src/features/session/lib/touches.ts';
import { callFailureFields, ExternalSetupFailed } from '#src/shared/model/protocol-failures.ts';
import { GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { handOffRule, pullRequestForge, pullRequestOf, stopWith, touchBranch } from '#tests/helpers/hand-off-checks.ts';
import { catalogSettings, placedAt } from '#tests/helpers/project-repositories.ts';
import { commitOn, EXISTS, existsAnswer, sharedBranches, workBranch } from '#tests/helpers/pull-request-world.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { standInForge } from '#tests/helpers/stand-in-forge.ts';
import { blockText } from '#tests/helpers/stop-answers.ts';

layer(SESSION_STATE_LAYER)('pull request exists', (it) => {
  it.effect(
    'a work branch with commits blocks, naming the branch, the push, the create command and the base it was cut from',
    () => {
      return Effect.gen(function* () {
        const root = yield* workBranch;

        const { decision } = yield* existsAnswer(root);

        assert.strictEqual(decision._tag, 'BlockStop');
        assert.include(blockText(decision), 'No pull request carries the commits of `feature/hap-1-x`.');
        assert.include(blockText(decision), 'git push -u origin HEAD');
        assert.include(blockText(decision), 'gh pr create --draft --base develop');
        assert.include(blockText(decision), 'say why in your hand-off');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'shares by default only the default branch origin/HEAD names, else main, and asks against it',
    () => {
      return Effect.gen(function* () {
        const defaults = {
          body: false,
          currency: false,
        };

        const root = yield* workBranch;
        const withoutHead = yield* existsAnswer(root, {}, defaults);
        yield* git(root, ['remote', 'set-head', 'origin', 'develop']);
        const withHead = yield* existsAnswer(root, {}, defaults);

        assert.include(blockText(withoutHead.decision), 'gh pr create --draft --base main');
        assert.include(blockText(withHead.decision), 'gh pr create --draft --base develop');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'an existing pull request passes, open or closed',
    () => {
      return Effect.gen(function* () {
        const root = yield* workBranch;

        const open = yield* existsAnswer(root, {
          'feature/hap-1-x': pullRequestOf('feature/hap-1-x'),
        });

        const closed = yield* existsAnswer(root, {
          'feature/hap-1-x': pullRequestOf('feature/hap-1-x', {
            state: 'closed',
          }),
        });

        assert.deepStrictEqual([open.decision._tag, closed.decision._tag], ['Allow', 'Allow']);
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a second turn asks the forge nothing, a record is never read for another branch, and an expired one is asked again',
    () => {
      return Effect.gen(function* () {
        const root = yield* workBranch;

        const pullRequests = {
          'feature/hap-1-x': pullRequestOf('feature/hap-1-x'),
        };

        const first = yield* existsAnswer(root, pullRequests);
        const second = yield* existsAnswer(root, pullRequests);

        const stop = yield* stopWith(root);
        yield* touchBranch(root, 'feature/hap-2-y', stop);
        yield* commitOn(root, 'other.ts');
        const other = yield* existsAnswer(root, pullRequests);

        const expired = yield* existsAnswer(root, pullRequests, {
          ...EXISTS,
          exists: {
            seenMinutes: 0,
          },
        });

        assert.deepStrictEqual([first.asked, second.asked, other.asked], [['feature/hap-1-x'], [], ['feature/hap-2-y']]);
        assert.include(expired.asked, 'feature/hap-1-x');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'protected branches and the deploy branches of the repository’s project are skipped; another branch is still asked',
    () => {
      return Effect.gen(function* () {
        const { root } = yield* sharedBranches;
        const stop = yield* stopWith(root);
        yield* touchBranch(root, 'release/2026', stop);
        yield* commitOn(root, 'release.ts');
        const rule = yield* handOffRule('pull-request', EXISTS);
        const { forge } = yield* pullRequestForge({});

        const resolver = yield* makeProjectResolver(
          catalogSettings({
            explicit: 'api',
          }),
        );

        const deploy = yield* rule.run(stop).pipe(
          Effect.provideService(ProjectResolver, resolver),
          Effect.provideService(
            PolicyRoot,
            PolicyRoot.of({
              root,
            }),
          ),
          Effect.provideService(Forge, forge),
        );

        const undeployed = yield* existsAnswer(root);

        yield* git(root, ['checkout', '--quiet', 'develop']);
        yield* commitOn(root, 'on-develop.ts');
        yield* touchBranch(root, 'staging-notes', stop);
        yield* git(root, ['checkout', '--quiet', 'develop']);

        const onDevelop = yield* existsAnswer(root, {
          'release/2026': pullRequestOf('release/2026'),
          'staging-notes': pullRequestOf('staging-notes'),
        });

        assert.deepStrictEqual([deploy._tag, undeployed.decision._tag, onDevelop.decision._tag], ['Allow', 'BlockStop', 'Allow']);
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'no fetched base passes, and a detached HEAD records nothing to judge',
    () => {
      return Effect.gen(function* () {
        const root = yield* workBranch;

        const noBase = yield* existsAnswer(
          root,
          {},
          {
            ...EXISTS,
            protectedBranches: ['trunk'],
          },
        );

        const shared = yield* sharedBranches;
        const detachedStop = yield* stopWith(shared.root);
        yield* git(shared.root, ['checkout', '--quiet', '--detach']);
        yield* commitOn(shared.root, 'detached.ts');
        yield* recordTouch(detachedStop, shared.root);
        const detached = yield* existsAnswer(shared.root);

        assert.deepStrictEqual([noBase.decision._tag, detached.decision._tag, detached.asked], ['Allow', 'Allow', []]);
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a branch ahead of staging targets staging; own commits already pushed still ask against develop',
    () => {
      return Effect.gen(function* () {
        const { root } = yield* sharedBranches;
        yield* git(root, ['checkout', '--quiet', '-b', 'hotfix-base', 'origin/staging']);
        yield* commitOn(root, 'staging.ts');
        yield* git(root, ['push', '--quiet', 'origin', 'HEAD:staging']);
        yield* git(root, ['fetch', '--quiet', 'origin']);
        const stop = yield* stopWith(root);
        yield* touchBranch(root, 'fix/hap-3-z', stop);
        yield* commitOn(root, 'fix.ts');

        const ahead = yield* existsAnswer(root);

        const pushed = yield* workBranch;
        yield* git(pushed, ['push', '--quiet', 'origin', 'feature/hap-1-x']);
        yield* git(pushed, ['fetch', '--quiet', 'origin']);
        const own = yield* existsAnswer(pushed);

        assert.include(blockText(ahead.decision), '--base staging');
        assert.include(blockText(own.decision), '--base develop');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a forge that cannot be asked fails the check, which fails open',
    () => {
      return Effect.gen(function* () {
        const root = yield* workBranch;
        const stop = yield* stopWith(root);
        const rule = yield* handOffRule('pull-request', EXISTS);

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
