import { assert, layer } from '@effect/vitest';
import { Array, Duration, Effect, FileSystem, Order, pipe, PlatformError, String } from 'effect';

import { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';
import { PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { worktreeFirstCallRule } from '#src/features/session/lib/worktree-first-call.ts';
import { sessionStartIn } from '#src/features/testing/lib/hook-payloads.ts';
import { repositoryWithWorktree } from '#tests/helpers/git-checkout.ts';
import { bashIn } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A stand-in worktree check that always finds one problem, so a Decision shows whether it ran.
 */
const rule = worktreeFirstCallRule(
  {
    check: () => {
      return Effect.succeed(['checked']);
    },
    unchecked: (_root, reason) => {
      return reason;
    },
  },
  Duration.seconds(5),
  PolicyIdSchema.make('stand-in'),
);

/**
 * A fault of the file system: the real one with one method misbehaving.
 */
type Fault = (fileSystem: FileSystem.FileSystem) => FileSystem.FileSystem;

/**
 * The fault of a commondir probe (`exists` of a path ending in `commondir`) that answers as given.
 */
const probeFault = (answer: Effect.Effect<never, PlatformError.PlatformError>): Fault => {
  return (fileSystem) => {
    return {
      ...fileSystem,
      exists: (file) => {
        if (pipe(file, String.endsWith('commondir'))) {
          return answer;
        }

        return fileSystem.exists(file);
      },
    };
  };
};

/**
 * The fault of a write of the stand-in's mark that answers as given.
 */
const markWriteFault = (answer: Effect.Effect<never, PlatformError.PlatformError>): Fault => {
  return (fileSystem) => {
    return {
      ...fileSystem,
      writeFileString: (file, data, options) => {
        if (pipe(file, String.endsWith('stand-in'))) {
          return answer;
        }

        return fileSystem.writeFileString(file, data, options);
      },
    };
  };
};

/**
 * Runs the effect on the real file system with the given fault.
 */
const withFault = (fault: Fault) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return FileSystem.FileSystem.use((fileSystem) => {
      return Effect.provideService(effect, FileSystem.FileSystem, fault(fileSystem));
    });
  };
};

/**
 * A commondir probe that fails with a denied permission.
 */
const DENIED_PROBE = probeFault(
  Effect.fail(
    PlatformError.systemError({
      _tag: 'PermissionDenied',
      method: 'exists',
      module: 'FileSystem',
    }),
  ),
);

/**
 * A commondir probe that dies.
 */
const DYING_PROBE = probeFault(Effect.die('the disk crashed'));

/**
 * A write of the stand-in's mark that fails for a reason other than the mark's being there.
 */
const FAILING_WRITE = markWriteFault(
  Effect.fail(
    PlatformError.systemError({
      _tag: 'Unknown',
      method: 'writeFileString',
      module: 'FileSystem',
    }),
  ),
);

/**
 * The tag of a Decision.
 */
const tagOf = (decision: Decision) => {
  return decision._tag;
};

layer(SESSION_STATE_LAYER)('worktreeFirstCallRule when the mark misbehaves', (it) => {
  it.effect('allows a tool call whose commondir probe fails or dies, never failing whatever the fail mode', () => {
    return Effect.gen(function* () {
      const { worktree } = yield* repositoryWithWorktree(true);

      const failed = yield* rule(bashIn(worktree, 'ls')).pipe(withFault(DENIED_PROBE));
      const died = yield* rule(bashIn(worktree, 'ls')).pipe(withFault(DYING_PROBE));

      assert.deepStrictEqual([tagOf(failed), tagOf(died)], ['Allow', 'Allow']);
    });
  });

  it.effect('still runs the check at a session start whose commondir probe dies', () => {
    return Effect.gen(function* () {
      const { worktree } = yield* repositoryWithWorktree(true);

      const decision = yield* rule(sessionStartIn(worktree)).pipe(withFault(DYING_PROBE));

      assert.deepStrictEqual(
        decision,
        DecisionSchema.cases.Context.make({
          text: 'checked',
        }),
      );
    });
  });

  it.effect('allows a tool call whose mark cannot be written for a reason other than its being there', () => {
    return Effect.gen(function* () {
      const { worktree } = yield* repositoryWithWorktree(true);

      const decision = yield* rule(bashIn(worktree, 'ls')).pipe(withFault(FAILING_WRITE));

      assert.strictEqual(decision._tag, 'Allow');
    });
  });

  it.effect('checks once when two first calls from a worktree arrive at the same time', () => {
    return Effect.gen(function* () {
      const { worktree } = yield* repositoryWithWorktree(true);

      const decisions = yield* Effect.all([rule(bashIn(worktree, 'ls')), rule(bashIn(worktree, 'pwd'))], {
        concurrency: 2,
      });

      assert.deepStrictEqual(Array.sort(Array.map(decisions, tagOf), Order.String), ['Allow', 'Context']);
    });
  });
});
