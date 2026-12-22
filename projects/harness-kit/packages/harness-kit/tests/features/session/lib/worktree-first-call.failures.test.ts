import { assert, layer } from '@effect/vitest';
import { structuredLogs } from '@microeinhundert/test-kit';
import { Array, Cause, Duration, Effect, Exit, FileSystem, Layer, Order, pipe, PlatformError, Schema, String } from 'effect';
import { TestConsole } from 'effect/testing';

import { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';
import { PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { worktreeCheckPending } from '#src/features/session/lib/worktree-check-pending.ts';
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
 * Runs the effect on the real file system with the given fault, and on a session state built on that file system, which
 * claims the marks.
 */
const withFault = (fault: Fault) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return FileSystem.FileSystem.use((fileSystem) => {
      return effect.pipe(Effect.provideServiceEffect(SessionState, SessionState.make), Effect.provideService(FileSystem.FileSystem, fault(fileSystem)));
    });
  };
};

/**
 * A commondir probe that fails with a denied permission.
 */
const DENIED_PROBE = probeFault(
  Effect.failSync(() => {
    return PlatformError.systemError({
      _tag: 'PermissionDenied',
      method: 'exists',
      module: 'FileSystem',
    });
  }),
);

/**
 * A commondir probe that dies.
 */
const DYING_PROBE = probeFault(Effect.die('the disk crashed'));

/**
 * A write of the stand-in's mark that fails for a reason other than the mark's being there.
 */
const FAILING_WRITE = markWriteFault(
  Effect.failSync(() => {
    return PlatformError.systemError({
      _tag: 'Unknown',
      method: 'writeFileString',
      module: 'FileSystem',
    });
  }),
);

/**
 * A `worktree_check_mark_failed` line as the structured test logger prints it.
 */
const MarkFailedLog = Schema.Struct({
  annotations: Schema.Struct({
    policy: Schema.String,
    problem: Schema.String,
  }),
  message: Schema.String,
});

/**
 * Decodes the lines the structured test logger printed as `worktree_check_mark_failed` lines.
 */
const decodeMarkFailedLogs = Schema.decodeUnknownEffect(Schema.Array(MarkFailedLog));

/**
 * The tag of a Decision.
 */
const tagOf = (decision: Decision) => {
  return decision._tag;
};

layer(Layer.merge(SESSION_STATE_LAYER, structuredLogs), {
  buildPerTest: true,
})('worktreeFirstCallRule when the mark misbehaves', (it) => {
  it.effect('allows a tool call whose commondir probe fails or dies, never failing whatever the fail mode', () => {
    return Effect.gen(function* () {
      const { worktree } = yield* repositoryWithWorktree(true);

      const failed = yield* rule(bashIn(worktree, 'ls')).pipe(withFault(DENIED_PROBE));
      const died = yield* rule(bashIn(worktree, 'ls')).pipe(withFault(DYING_PROBE));

      assert.deepStrictEqual([tagOf(failed), tagOf(died)], ['Allow', 'Allow']);
    });
  });

  it.effect('admits a tool call at the gate when its commondir probe fails, and lets a probe that dies reach the dispatcher', () => {
    return Effect.gen(function* () {
      const { worktree } = yield* repositoryWithWorktree(true);
      const pending = worktreeCheckPending(PolicyIdSchema.make('stand-in'));

      const failed = yield* pending(bashIn(worktree, 'ls')).pipe(withFault(DENIED_PROBE));
      const died = yield* pending(bashIn(worktree, 'ls')).pipe(withFault(DYING_PROBE), Effect.exit);

      assert.deepStrictEqual([failed, Exit.isFailure(died) && Cause.hasDies(died.cause)], [true, true]);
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

  it.effect('logs worktree_check_mark_failed with the Policy and the problem when the mark fails or dies', () => {
    return Effect.gen(function* () {
      const { worktree } = yield* repositoryWithWorktree(true);

      yield* rule(bashIn(worktree, 'ls')).pipe(withFault(DENIED_PROBE));
      yield* rule(bashIn(worktree, 'ls')).pipe(withFault(DYING_PROBE));

      const lines = yield* Effect.flatMap(TestConsole.logLines, decodeMarkFailedLogs);

      const logged = Array.map(lines, ({ annotations, message }) => {
        return [message, annotations.policy];
      });

      const problems = Array.map(lines, ({ annotations }) => {
        return annotations.problem;
      });

      assert.deepStrictEqual(logged, [
        ['worktree_check_mark_failed', 'stand-in'],
        ['worktree_check_mark_failed', 'stand-in'],
      ]);
      assert.match(Array.join(problems, '\n'), /PermissionDenied[\s\S]*\n[\s\S]*the disk crashed/u);
    });
  });
});
