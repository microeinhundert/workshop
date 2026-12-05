import { assert, layer } from '@effect/vitest';
import { runProcess } from '@microeinhundert/effect-kit';
import { Duration, Effect, Option, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { ALIVE_SCRIPT } from '#src/features/gate/api/gate-processes.ts';
import { deadPid } from '#tests/helpers/build-lock-files.ts';
import { GATE_SERVICES } from '#tests/helpers/gate-runs.ts';
import { probeAsNobody } from '#tests/helpers/other-user.ts';

/**
 * The process group of a process of this test, read from `ps`.
 */
const ownGroup = Effect.gen(function* () {
  const run = yield* runProcess(
    ChildProcess.make('sh', ['-c', 'ps -o pgid= -p "$PPID"'], {
      forceKillAfter: Duration.seconds(1),
      stdin: 'ignore',
    }),
  );

  return String.trim(run.stdout);
});

layer(GATE_SERVICES)('The gate’s liveness probe', (it) => {
  // Where the test cannot become another user, `setpriv` fails even on `exit 0`: the test is skipped, not passed.
  it.effect('counts a process of another user as alive, as it only refuses the signal, and one that has ended as gone', (context) => {
    return Effect.gen(function* () {
      const canSwitch = yield* probeAsNobody('exit 0');

      if (Option.isNone(canSwitch)) {
        context.skip('the test cannot become another user (setpriv)');
      }

      const gone = yield* deadPid;
      const group = yield* ownGroup;

      const init = yield* probeAsNobody(ALIVE_SCRIPT, '1', '');
      const grouped = yield* probeAsNobody(ALIVE_SCRIPT, '', group);
      const ended = yield* probeAsNobody(ALIVE_SCRIPT, `${gone}`, '');

      assert.isTrue(Option.isSome(init));
      assert.isTrue(Option.isSome(grouped));
      assert.isTrue(Option.isNone(ended));
    });
  });
});
