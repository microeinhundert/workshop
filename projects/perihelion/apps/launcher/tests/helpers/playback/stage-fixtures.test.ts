import { NodeServices } from '@effect/platform-node';
import { assert, describe, layer } from '@effect/vitest';
import { PROCESS_GRACE, runProcess, unindent } from '@microeinhundert/effect-kit';
import { Cause, Duration, Effect } from 'effect';
import { ChildProcess } from 'effect/process';

import { CASE_TIMEOUT, programOf, standIn, startedElsewhere } from '#tests/helpers/playback/stage-fixtures.ts';

describe(
  'A stand-in for the Stage',
  {
    timeout: Duration.toMillis(CASE_TIMEOUT),
  },
  () => {
    layer(NodeServices.layer, {
      excludeTestServices: true,
    })((it) => {
      it.effect('names its process before Node has loaded', () => {
        return Effect.gen(function* () {
          const stage = yield* standIn();

          // An option Node does not know ends it before it loads the program.
          const command = ChildProcess.make(stage.executable, [], {
            env: {
              NODE_OPTIONS: '--no-such-option',
            },
            extendEnv: true,
            forceKillAfter: PROCESS_GRACE,
            stdin: 'ignore',
          });

          const { exitCode, pid, stderr } = yield* runProcess(command);
          const hasRun = yield* stage.hasRun;

          assert.notStrictEqual(exitCode, 0);
          assert.include(stderr, '--no-such-option');
          assert.isTrue(hasRun);

          const named = yield* stage.pid;

          assert.strictEqual(named, pid);
        });
      });

      it.effect('fails the test with what it said where it ends before it listens', () => {
        return Effect.gen(function* () {
          const stage = yield* standIn();

          // A program of the shell alone, which ends at once however long Node takes to load.
          const executable = yield* programOf(unindent`
            #!/bin/sh
            echo 'no lamp in the truss' >&2
            exit 3
          `);

          const cause = yield* startedElsewhere({
            ...stage,
            executable,
          }).pipe(Effect.sandbox, Effect.flip);

          const text = Cause.pretty(cause);

          assert.include(text, 'the stand-in ended before it listened: exit code 3');
          assert.include(text, 'no lamp in the truss');
        });
      });
    });
  },
);
