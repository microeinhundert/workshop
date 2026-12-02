import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Duration, Effect, Function, Option, Path, Result } from 'effect';

import { CODEGRAPH_CONSTRUCTOR } from '#src/features/codegraph/lib/codegraph-constructor.ts';
import { configPolicies } from '#src/features/config/lib/config-loading.ts';
import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import type { PolicyConstructor } from '#src/features/config/model/policy-constructor.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { sessionCheckoutRoot, sessionStartDecision } from '#src/features/session/lib/session-start-check.ts';
import { sessionStartIn } from '#src/features/testing/lib/hook-payloads.ts';
import { WORKSPACE_LINKS_CONSTRUCTOR } from '#src/features/workspace/lib/workspace-links-constructor.ts';
import { WORKTREE_HEALTH_CONSTRUCTOR } from '#src/features/worktree/lib/worktree-health-constructor.ts';
import { worktreeOfInstalledCheckout } from '#tests/helpers/workspace-checkout.ts';

/**
 * How long Claude Code lets a session-start hook run when its configuration sets the usual `timeout`.
 */
const HOOK_LIMIT = Duration.seconds(10);

/**
 * The kit's session-start constructors.
 */
const SESSION_START_CONSTRUCTORS: readonly PolicyConstructor[] = [CODEGRAPH_CONSTRUCTOR, WORKSPACE_LINKS_CONSTRUCTOR, WORKTREE_HEALTH_CONSTRUCTOR];

layer(NodeServices.layer)('Session-start check', (it) => {
  it.effect('is the worktree an agent works in, not the main checkout around it', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { worktree } = yield* worktreeOfInstalledCheckout;

      const root = yield* sessionCheckoutRoot(sessionStartIn(path.join(worktree, 'apps', 'site')));

      assert.strictEqual(root, worktree);
    });
  });

  it.effect('is the working directory itself when it is inside no checkout', () => {
    return Effect.gen(function* () {
      const directory = yield* temporaryDirectory();

      const root = yield* sessionCheckoutRoot(sessionStartIn(directory));

      assert.strictEqual(root, directory);
    });
  });

  it.effect('allows the session start without context when a check finds nothing, and joins the contexts it finds', () => {
    return Effect.sync(() => {
      assert.deepStrictEqual(
        [sessionStartDecision([]), sessionStartDecision(['one', 'two'])],
        [
          DecisionSchema.cases.Allow.make({}),
          DecisionSchema.cases.Context.make({
            text: 'one\n\ntwo',
          }),
        ],
      );
    });
  });

  it.effect('gives every session-start built-in a default timeout that keeps the hook within the 10 s Claude Code allows', () => {
    return Effect.sync(() => {
      const timeouts = Array.map(SESSION_START_CONSTRUCTORS, (constructor) => {
        return Duration.isLessThan(constructor.timeoutFor({}), HOOK_LIMIT);
      });

      assert.deepStrictEqual(timeouts, [true, true, true]);
    });
  });

  it.effect('gives a configured Policy a timeout 3 s past its deadline, unless its entry sets one', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'harness.config.json': {
          policies: [
            {
              id: 'codegraph',
              options: {
                deadlineMillis: 45_000,
              },
              use: 'codegraph',
            },
            {
              id: 'workspace-links',
              use: 'workspace-links',
            },
            {
              id: 'worktree-health',
              options: {
                deadlineMillis: 2000,
              },
              use: 'worktree-health',
            },
            {
              id: 'worktree-health-fixed',
              options: {
                deadlineMillis: 2000,
              },
              timeoutMillis: 7000,
              use: 'worktree-health',
            },
          ],
        },
      });

      const policies = yield* configPolicies(BUILT_IN_CONSTRUCTORS, path.join(root, 'harness.config.json'));

      const timeouts = Array.filterMap(policies, (policy) => {
        return Result.fromOption(
          Option.liftPredicate(policy, (configured) => {
            return Array.contains(['codegraph', 'workspace-links', 'worktree-health', 'worktree-health-fixed'], configured.id);
          }),
          Function.constVoid,
        ).pipe(
          Result.map((configured) => {
            return Duration.toMillis(configured.timeout);
          }),
        );
      });

      assert.deepStrictEqual(timeouts, [48_000, 9000, 5000, 7000]);
    });
  });
});
