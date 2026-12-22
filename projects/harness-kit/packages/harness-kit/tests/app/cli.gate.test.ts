import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runProcess, unindent } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Duration, Effect } from 'effect';
import { ChildProcess } from 'effect/process';

import { binEnvironment, freshBundledBin } from '#tests/helpers/bundled-bin.ts';

/**
 * How long one scenario may take.
 */
const SCENARIO_TIMEOUT = Duration.seconds(60);

/**
 * Starts an exclusive run as gate `holder` of a command that runs until the file `released` is there, or gives up after
 * 600 looks at it a tenth of a second apart (a minute at least, longer on a busy machine), and goes on once that
 * command runs and the runner printed where its record is, or once the runner ended before. A fixed wait would be over
 * before that on a busy machine.
 */
const STARTED_HOLDER = unindent`
  node "$1" gate run --exclusive holder -- sh -c 'touch "$1/started"; i=0; until [ -e "$1/released" ] || [ "$i" -ge 600 ]; do sleep 0.1; i=$((i + 1)); done' held "$2" > "$2/holder.out" 2>&1 &
  runner=$!
  while kill -0 "$runner" 2>/dev/null && ! { [ -e "$2/started" ] && grep -q " record " "$2/holder.out"; }; do sleep 0.1; done
`;

/**
 * Stops the runner of a started gate `holder` with a TERM, and prints the runner's exit code, then what it printed.
 */
const STOPPED_HOLDER = unindent`
  ${STARTED_HOLDER}
  kill -TERM "$runner"
  wait "$runner"
  echo "exit $?"
  cat "$2/holder.out"
`;

/**
 * Kills the runner of a started gate `holder`, awaits the run for a second, starts an exclusive run `after`, lets the
 * holder's command end once `after` has said that it waits, or ended, and prints each exit code and what the commands
 * printed.
 */
const KILLED_HOLDER = unindent`
  ${STARTED_HOLDER}
  kill -KILL "$runner"
  wait "$runner" 2>/dev/null
  record=$(head -n 1 "$2/holder.out" | sed "s/.* record //")
  node "$1" gate await "$record" --for 1
  echo "await $?"
  node "$1" gate run --exclusive --timeout 40 after -- true > "$2/after.out" 2>&1 &
  after=$!
  while kill -0 "$after" 2>/dev/null && ! grep -q " queued behind " "$2/after.out"; do sleep 0.1; done
  touch "$2/released"
  wait "$after"
  echo "after $?"
  cat "$2/after.out"
`;

/**
 * Runs a scenario script in a fresh working copy with a fresh gate store, the bundled bin and the folder as its
 * arguments; returns what it printed.
 */
const scenario = Effect.fn('scenario')(function* (script: string) {
  const bin = yield* freshBundledBin;

  const copy = yield* temporaryDirectory({
    '.git/HEAD': 'ref: refs/heads/main\n',
  });

  const store = yield* temporaryDirectory({});

  const run = yield* runProcess(
    ChildProcess.make('sh', ['-c', script, 'scenario', bin, store], {
      cwd: copy,
      env: {
        ...binEnvironment(),
        HARNESS_KIT_GATE_DIR: store,
        HARNESS_KIT_GATE_POLL_MILLIS: '100',
      },
      extendEnv: true,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );

  return run.stdout;
});

layer(NodeServices.layer, {
  excludeTestServices: true,
  timeout: SCENARIO_TIMEOUT,
})('Bundled bin running gates', (it) => {
  it.effect(
    'a holder stopped by a TERM exits 143, records stopped (signal 15) and its command ends',
    () => {
      return Effect.gen(function* () {
        const output = yield* scenario(STOPPED_HOLDER);

        assert.include(output, 'exit 143');
        assert.include(output, 'harness-kit gate: holder stopped (signal 15)');
      });
    },
    Duration.toMillis(SCENARIO_TIMEOUT),
  );

  it.effect(
    'a killed holder whose command still runs keeps the lock, its await reports the group with 125, and the lock clears once the group ends',
    () => {
      return Effect.gen(function* () {
        const output = yield* scenario(KILLED_HOLDER);

        assert.match(output, /harness-kit gate: ended without a record, and its command still runs as process group \d+/u);
        assert.include(output, 'await 125');
        assert.match(output, /harness-kit gate: after queued behind holder\./u);
        assert.include(output, 'harness-kit gate: after exited 0');
        assert.include(output, 'after 0');
      });
    },
    Duration.toMillis(SCENARIO_TIMEOUT),
  );
});
