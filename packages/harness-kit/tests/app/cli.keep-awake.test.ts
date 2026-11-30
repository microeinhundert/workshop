import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Effect, FileSystem, Layer, Option, Path, pipe, Schema, String } from 'effect';

import { HookInputSchema, SessionIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { KeepAwakeProcesses } from '#src/features/power/api/keep-awake-processes.ts';
import { KeepAwakeRecordSchema } from '#src/features/power/model/keep-awake.ts';
import { hookPayloadOf } from '#src/features/testing/lib/hook-payloads.ts';
import { runBundledBinIn } from '#tests/helpers/bundled-bin.ts';

/**
 * A harmless stand-in for the keep-awake command, so the test holds nothing awake: it sleeps and ends by itself.
 */
const STAND_IN = ['sleep', '47'];

/**
 * Reads the session's PID file.
 */
const decodeRecord = Schema.decodeEffect(Schema.fromJsonString(KeepAwakeRecordSchema));

/**
 * The fields of a call of the main session in the given working copy.
 */
const callFields = (root: string) => {
  return {
    agentId: Option.none(),
    agentType: Option.none(),
    cwd: root,
    sessionId: SessionIdSchema.make('session-1'),
    transcriptPath: `${root}/transcript.jsonl`,
  };
};

layer(KeepAwakeProcesses.layerNoDeps.pipe(Layer.provideMerge(NodeServices.layer)))('Bundled bin keeping the machine awake', (it) => {
  it.effect('a configured keep-awake entry starts its command at a prompt and stops it at the stop, printing nothing', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const keepAwakeProcesses = yield* KeepAwakeProcesses;

      const root = yield* temporaryDirectory({
        '.git/HEAD': 'ref: refs/heads/main\n',
        'harness.config.json': {
          policies: [
            {
              id: 'keep-awake',
              options: {
                command: STAND_IN,
              },
              use: 'keep-awake',
            },
          ],
        },
      });

      const pidFile = path.join(root, '.git', 'harness-kit', 'session-1', 'keep-awake');

      const prompt = yield* runBundledBinIn(
        root,
        ['hook', 'UserPromptSubmit'],
        hookPayloadOf(
          HookInputSchema.cases.UserPromptSubmit.make({
            ...callFields(root),
            event: 'UserPromptSubmit',
            prompt: 'Fix the build',
          }),
        ),
      );

      const record = yield* Effect.flatMap(fileSystem.readFileString(pidFile), decodeRecord);
      yield* Effect.addFinalizer(() => {
        return Effect.ignore(keepAwakeProcesses.stop(record.pid));
      });
      const running = yield* keepAwakeProcesses.inspect(record.pid);

      const stop = yield* runBundledBinIn(
        root,
        ['hook', 'Stop'],
        hookPayloadOf(
          HookInputSchema.cases.Stop.make({
            ...callFields(root),
            event: 'Stop',
            lastAssistantMessage: Option.none(),
            stopHookActive: false,
          }),
        ),
      );

      const afterStop = yield* keepAwakeProcesses.inspect(record.pid);
      const left = yield* fileSystem.exists(pidFile);

      assert.deepStrictEqual([prompt.exitCode, prompt.stdout, stop.exitCode, stop.stdout], [0, '', 0, '']);
      assert.isTrue(
        Option.exists(running, (process) => {
          return pipe(process.commandLine, String.endsWith('sleep 47'));
        }),
      );
      assert.isFalse(
        Option.exists(afterStop, (process) => {
          return pipe(process.commandLine, String.endsWith('sleep 47'));
        }),
      );
      assert.isFalse(left);
    });
  });
});
