import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { runProcess } from '@studio/effect-kit';
import { temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Array, Duration, Effect, Path } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * The bundled bin `npm run build` writes, from this file's folder.
 */
const BUNDLED_BIN = ['..', '..', 'dist', 'cli.mjs'];

/**
 * How long one scenario may take.
 */
const SCENARIO_TIMEOUT = Duration.seconds(60);

/**
 * Starts an exclusive run of `sleep 30` as gate `holder`, stops its runner with a TERM once it started, and prints the
 * runner's exit code, then what it printed.
 */
const STOPPED_HOLDER = Array.join(['node "$1" gate run --exclusive holder -- sleep 30 > "$2/holder.out" 2>&1 &', 'runner=$!', 'sleep 1', 'kill -TERM "$runner"', 'wait "$runner"', 'echo "exit $?"', 'cat "$2/holder.out"'], '\n');

/**
 * Starts an exclusive run of `sleep 3` as gate `holder`, kills its runner, then awaits it for a second and starts an
 * exclusive run `after`, printing each exit code and what the commands printed.
 */
const KILLED_HOLDER = Array.join(
  [
    'node "$1" gate run --exclusive holder -- sleep 3 > "$2/holder.out" 2>&1 &',
    'runner=$!',
    'sleep 1',
    'kill -KILL "$runner"',
    'wait "$runner" 2>/dev/null',
    'record=$(head -n 1 "$2/holder.out" | sed "s/.* record //")',
    'node "$1" gate await "$record" --for 1',
    'echo "await $?"',
    'node "$1" gate run --exclusive --timeout 20 after -- true',
    'echo "after $?"',
  ],
  '\n',
);

/**
 * Runs a scenario script in a fresh working copy with a fresh gate store, the bundled bin and the folder as its
 * arguments; returns what it printed.
 */
const scenario = Effect.fn('scenario')(function* (script: string) {
  const path = yield* Path.Path;

  const copy = yield* temporaryDirectory({
    '.git/HEAD': 'ref: refs/heads/main\n',
  });

  const store = yield* temporaryDirectory({});

  const run = yield* runProcess(
    ChildProcess.make('sh', ['-c', script, 'scenario', path.join(import.meta.dirname, ...BUNDLED_BIN), store], {
      cwd: copy,
      env: {
        HARNESS_KIT_GATE_DIR: store,
        HARNESS_KIT_GATE_POLL_MILLIS: '100',
        NODE_DISABLE_COMPILE_CACHE: undefined,
        NODE_V8_COVERAGE: undefined,
      },
      extendEnv: true,
      forceKillAfter: Duration.seconds(1),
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
