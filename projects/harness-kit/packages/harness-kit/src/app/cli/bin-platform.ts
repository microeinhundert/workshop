import { NodeFileSystem, NodePath, NodeStdio } from '@effect/platform-node';
import { Context, Effect, FileSystem, Layer, Path, type Scope } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { loadChunk } from '#src/shared/lib/bundle-chunk.ts';

/**
 * Node's process spawner, loaded from its chunk and built in the given scope.
 */
const loadedSpawner = Effect.fn('loadedSpawner')(function* (scope: Scope.Scope) {
  const { layer } = yield* loadChunk(() => {
    return import('@effect/platform-node/NodeChildProcessSpawner');
  });

  const built = yield* Layer.buildWithScope(layer, scope);

  return Context.get(built, ChildProcessSpawner.ChildProcessSpawner);
});

/**
 * Node's process spawner, loaded and built on the first spawn: `@effect/platform-node`'s spawner imports
 * `node:child_process`, `node:net` and `node:util`, whose loading is a share of a warm hook's CPU time
 * (projects/harness-kit/packages/harness-kit/docs/bin.md#a-warm-hook-answers-within-200-ms-of-cpu-time), though most
 * hook calls spawn nothing. `vp pack` writes it into a chunk of its own, which the first spawn loads; it is built in
 * the layer's scope, as `NodeServices.layer` builds it.
 */
const onDemandSpawner = Layer.effect(
  ChildProcessSpawner.ChildProcessSpawner,
  Effect.gen(function* () {
    const platform = yield* Effect.map(Effect.context<FileSystem.FileSystem | Path.Path>(), Context.pick(FileSystem.FileSystem, Path.Path));
    const scope = yield* Effect.scope;
    const spawner = yield* loadedSpawner(scope).pipe(Effect.provideContext(platform), Effect.cached);

    return ChildProcessSpawner.make((command) => {
      return Effect.flatMap(spawner, (loaded) => {
        return loaded.spawn(command);
      });
    });
  }),
);

/**
 * The Node services the bin runs on: the file system, paths, standard I/O and a process spawner, as
 * `NodeServices.layer` provides them but with the spawner loaded on demand ({@link onDemandSpawner}) and without the
 * terminal, which only the command line asks for (`command-line.ts` provides it), so a hook call loads neither.
 */
export const BIN_PLATFORM = onDemandSpawner.pipe(Layer.provideMerge(Layer.mergeAll(NodeFileSystem.layer, NodePath.layer, NodeStdio.layer)));
