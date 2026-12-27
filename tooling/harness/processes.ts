import { Duration, Effect, Layer, String } from '@microeinhundert/harness-kit/effect';
import { NodeChildProcessSpawner, NodeFileSystem, NodePath } from '@microeinhundert/harness-kit/effect/platform-node';
import { ChildProcess, ChildProcessSpawner } from '@microeinhundert/harness-kit/effect/process';

/**
 * How long a stopped `gh` or `git` gets to exit before it is killed, as `PROCESS_GRACE` of
 * `@microeinhundert/effect-kit`, which the configuration does not import: it loads only the kit's own Effect.
 */
const PROCESS_GRACE = Duration.seconds(1);

/**
 * The processes of the `merge-target` and `worktree-stash` Policies: Node's spawner, with the files and paths it
 * needs.
 */
const PROCESSES = NodeChildProcessSpawner.layer.pipe(Layer.provide(Layer.mergeAll(NodeFileSystem.layer, NodePath.layer)));

/**
 * Gives an effect the processes it starts, built in a scope that lives as long as the effect (as `provideBuilt` of
 * `@microeinhundert/effect-kit` does).
 */
const withProcesses = <Success, Failure>(effect: Effect.Effect<Success, Failure, ChildProcessSpawner.ChildProcessSpawner>) => {
  return Effect.scopedWith((scope) => {
    return Effect.flatMap(Layer.buildWithScope(PROCESSES, scope), (context) => {
      return Effect.provideContext(effect, context);
    });
  });
};

/**
 * What `gh` or `git` prints, trimmed, whatever status it exits with; it fails where the program cannot be started. It
 * runs as a process of the configuration's own: `ghRun` and `gitRun` of `@microeinhundert/git` would load a second,
 * unbundled Effect on every hook call.
 */
export const printed = Effect.fnUntraced(function* (program: 'gh' | 'git', parameters: readonly string[]) {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  const answer = ChildProcess.make(program, parameters, {
    forceKillAfter: PROCESS_GRACE,
    stdin: 'ignore',
  });

  return yield* Effect.map(childProcessSpawner.string(answer), String.trim);
}, withProcesses);
