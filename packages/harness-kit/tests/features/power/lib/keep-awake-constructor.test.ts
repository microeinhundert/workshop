import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, FileSystem, Function, Layer, Option, pipe, Result, String } from 'effect';

import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import { PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { mergeDecisions } from '#src/features/hook/model/verdict.ts';
import { KeepAwakeProcesses } from '#src/features/power/api/keep-awake-processes.ts';
import { KEEP_AWAKE_CONSTRUCTOR } from '#src/features/power/lib/keep-awake-constructor.ts';
import { decodeKeepAwakeRecord, type ProcessInfo } from '#src/features/power/model/keep-awake.ts';
import { promptIn, stopIn } from '#tests/helpers/keep-awake-world.ts';
import { placedAt } from '#tests/helpers/project-repositories.ts';
import { SESSION_STATE_LAYER, withEnvironment } from '#tests/helpers/session-state.ts';

/**
 * The Verdict of a call every Policy allowed.
 */
const ALLOWED = mergeDecisions([]);

/**
 * Whether a process shows the harmless stand-in command the test configures.
 */
const runsStandIn = (info: Option.Option<ProcessInfo>) => {
  return Option.exists(info, (process) => {
    return pipe(process.commandLine, String.endsWith('sleep 39'));
  });
};

layer(KeepAwakeProcesses.layerNoDeps.pipe(Layer.provideMerge(SESSION_STATE_LAYER)))('KEEP_AWAKE_CONSTRUCTOR', (it) => {
  it.effect('is a built-in constructor named keep-awake that fails open', () => {
    return Effect.sync(() => {
      const found = Array.findFirst(BUILT_IN_CONSTRUCTORS, (constructor) => {
        return constructor.name === 'keep-awake';
      });

      assert.deepStrictEqual(
        Option.map(found, (constructor) => {
          return constructor.failMode;
        }),
        Option.some('open'),
      );
    });
  });

  it.effect('its rule starts the configured command at a prompt and stops it at the stop, on the machine’s processes', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const keepAwakeProcesses = yield* KeepAwakeProcesses;

      const root = yield* temporaryDirectory({
        '.git/HEAD': 'ref: refs/heads/main\n',
      });

      const rule = yield* Effect.fromResult(
        KEEP_AWAKE_CONSTRUCTOR.requireRule(
          {
            command: ['sleep', '39'],
          },
          PolicyIdSchema.make('keep-awake'),
        ),
      );

      const afterVerdict = rule.afterVerdict ?? Function.constant(Effect.void);

      yield* afterVerdict(promptIn(root, 'session-1'), ALLOWED).pipe(placedAt(root));
      const text = yield* fileSystem.readFileString(`${root}/.git/harness-kit/session-1/keep-awake`);
      const record = yield* decodeKeepAwakeRecord(text);

      yield* Effect.addFinalizer(() => {
        return Effect.ignore(keepAwakeProcesses.stop(record.pid));
      });
      const running = yield* keepAwakeProcesses.inspect(record.pid);
      yield* afterVerdict(stopIn(root, 'session-1'), ALLOWED).pipe(placedAt(root));
      const afterStop = yield* keepAwakeProcesses.inspect(record.pid);

      assert.deepStrictEqual([runsStandIn(running), runsStandIn(afterStop)], [true, false]);
    }).pipe(withEnvironment({}));
  });

  it.effect('no change of its options loosens a guardrail, since it guards nothing', () => {
    return Effect.sync(() => {
      const loosenings = KEEP_AWAKE_CONSTRUCTOR.requireLoosenings(
        {
          rearmOnStopBlock: true,
        },
        {
          command: ['caffeinate', '-i'],
          rearmOnStopBlock: false,
        },
      );

      assert.deepStrictEqual(loosenings, Result.succeed([]));
    });
  });

  it.effect('refuses a command without a program', () => {
    return Effect.sync(() => {
      const rule = KEEP_AWAKE_CONSTRUCTOR.requireRule(
        {
          command: [],
        },
        PolicyIdSchema.make('keep-awake'),
      );

      assert.isTrue(Result.isFailure(rule));
    });
  });
});
