import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Array, Duration, Effect, Path } from 'effect';

import { CODEGRAPH_CONSTRUCTOR } from '#src/features/codegraph/lib/codegraph-session-start.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { sessionCheckoutRoot, sessionStartDecision } from '#src/features/session/lib/session-start-check.ts';
import { sessionStartIn } from '#src/features/testing/lib/hook-payloads.ts';
import { WORKSPACE_LINKS_CONSTRUCTOR } from '#src/features/workspace/lib/workspace-links.ts';
import { WORKTREE_HEALTH_CONSTRUCTOR } from '#src/features/worktree/lib/worktree-health.ts';
import { worktreeOfInstalledCheckout } from '#tests/helpers/workspace-checkout.ts';

/**
 * How long Claude Code lets a session-start hook run when its configuration sets the usual `timeout`.
 */
const HOOK_LIMIT = Duration.seconds(10);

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

  it.effect('gives every session-start built-in a timeout that keeps the hook within the 10 s Claude Code allows', () => {
    return Effect.sync(() => {
      const timeouts = Array.map([CODEGRAPH_CONSTRUCTOR, WORKSPACE_LINKS_CONSTRUCTOR, WORKTREE_HEALTH_CONSTRUCTOR], (constructor) => {
        return Duration.isLessThan(constructor.timeout, HOOK_LIMIT);
      });

      assert.deepStrictEqual(timeouts, [true, true, true]);
    });
  });
});
