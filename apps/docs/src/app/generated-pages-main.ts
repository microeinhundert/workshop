import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Effect, type FileSystem, type Path } from 'effect';
import type { ChildProcessSpawner } from 'effect/process';

/**
 * What a docs app's page generator runs on: Node's file system, path and process spawner.
 */
type GeneratorServices = ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path;

/**
 * Runs a docs app's page generator as the program of `src/app/generate-pages.ts`: it writes the pages
 * the build generates from the kit's code into `content/docs/`, before `react-router build` or `dev`
 * reads the content (`npm run build`, `npm run dev`). The app passes its own `writeGeneratedPages`.
 */
export const generatedPagesMain = <Failure>(write: (contentFolder: string) => Effect.Effect<unknown, Failure, GeneratorServices>) => {
  write('content/docs').pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain());
};
