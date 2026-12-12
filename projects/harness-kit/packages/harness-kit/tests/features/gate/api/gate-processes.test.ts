import { assert, layer } from '@effect/vitest';
import { canBecomeNobody, probeAsNobody } from '@microeinhundert/test-kit/shared/lib/other-user.ts';
import { Effect, Option } from 'effect';

import { ALIVE_SCRIPT } from '#src/features/gate/api/gate-processes.ts';
import { deadPid } from '#tests/helpers/dead-pid.ts';
import { GATE_SERVICES, ownGroup } from '#tests/helpers/gate-runs.ts';

layer(GATE_SERVICES)('The gate’s liveness probe', (it) => {
  // Where the test cannot become another user, `setpriv` fails even on `exit 0`: the test is skipped, not passed.
  it.effect.skipIf(!canBecomeNobody())('counts a process of another user as alive, as it only refuses the signal, and one that has ended as gone', () => {
    return Effect.gen(function* () {
      const gone = yield* deadPid;
      const group = yield* ownGroup;

      const init = yield* probeAsNobody(ALIVE_SCRIPT, '1', '');
      const grouped = yield* probeAsNobody(ALIVE_SCRIPT, '', `${group}`);
      const ended = yield* probeAsNobody(ALIVE_SCRIPT, `${gone}`, '');

      assert.isTrue(Option.isSome(init));
      assert.isTrue(Option.isSome(grouped));
      assert.isTrue(Option.isNone(ended));
    });
  });
});
