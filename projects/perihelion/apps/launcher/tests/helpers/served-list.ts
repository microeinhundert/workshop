import type { PackagedStage } from '@microeinhundert/perihelion-launcher-cli/testing';
import { Effect, FileSystem, MutableRef, Path, Record, Tuple } from 'effect';

import type { TestLauncher } from '#tests/helpers/install-runs.ts';

/**
 * Serves the file of a list and the archives of packaged Stages from a launcher's source, and nothing else.
 */
export const serveList = Effect.fnUntraced(function* ({ server }: TestLauncher, list: string, stages: readonly PackagedStage[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const archives = yield* Effect.forEach(
    stages,
    ({ file }) => {
      return Effect.map(fileSystem.readFile(file), (bytes) => {
        return Tuple.make(`/${path.basename(file)}`, bytes);
      });
    },
    {
      concurrency: 1,
    },
  );

  const signed = yield* fileSystem.readFile(list);

  MutableRef.set(server.files, Record.set(Record.fromEntries(archives), '/list.json', signed));
});
