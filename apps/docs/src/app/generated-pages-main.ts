import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Effect, type FileSystem, type Path } from 'effect';
import type { ChildProcessSpawner } from 'effect/process';

import { writeGlossaryPage } from '#src/shared/lib/project-glossary.ts';

/**
 * What a docs app's page generator runs on: Node's file system, path and process spawner.
 */
type GeneratorServices = ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path;

/**
 * The folder a docs app's pages lie in, below the app, which the generator runs in.
 */
const CONTENT_FOLDER = 'content/docs';

/**
 * Runs a docs app's page generator as the program of `src/app/generate-pages.ts`: it writes the pages the build
 * generates into `content/docs/`, before `react-router build` or `dev` reads the content (`npm run build`, `npm
 * run dev`): the reference from the project's code, which the app passes its own `writeGeneratedPages` for, and
 * the Glossary page from the project's `GLOSSARY.md`.
 */
export const generatedPagesMain = <Failure>(write: (contentFolder: string) => Effect.Effect<unknown, Failure, GeneratorServices>) => {
  write(CONTENT_FOLDER).pipe(Effect.andThen(writeGlossaryPage(CONTENT_FOLDER)), Effect.provide(NodeServices.layer), NodeRuntime.runMain());
};
