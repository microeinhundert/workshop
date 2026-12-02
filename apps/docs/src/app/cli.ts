import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { workspaceRoot } from '@microeinhundert/oxlint-config/workspace-root';
import { Array, Console, Effect, Path } from 'effect';
import { Argument, Command } from 'effect/cli';

import { assemble } from '#src/app/cli/assemble.ts';
import { DOCS_BASE_PATH } from '#src/app/vite/site-location.ts';

/**
 * Version the command line reports; the package is private and unversioned.
 */
const VERSION = '0.0.0';

/**
 * Assembles the deployment of the workspace this package belongs to into the given folder.
 */
const assembleFromWorkspace = Effect.fn('assembleFromWorkspace')(function* (out: string) {
  const path = yield* Path.Path;
  const root = yield* workspaceRoot(import.meta.dirname);
  const projects = yield* assemble(root, path.resolve(out), DOCS_BASE_PATH);

  yield* Console.log(`assembled ${projects.length} documented project(s) into ${out}: ${Array.join(projects, ', ')}`);
});

/**
 * `assemble <out>`: copies every project's built docs into `<out>/<project>/` and writes the pages beside them that list,
 * index and map the projects.
 */
const assembleCommand = Command.make(
  'assemble',
  {
    out: Argument.String('out').pipe(Argument.withDescription('The folder to write the deployment into, replaced if it exists')),
  },
  ({ out }) => {
    return assembleFromWorkspace(out);
  },
).pipe(Command.withDescription("Assemble the projects' built docs (projects/*/apps/docs/dist/pages) into one deployment for GitHub Pages"));

/**
 * Assembles the deployment named on the command line, on Node's file system and processes.
 */
Command.run(assembleCommand, {
  version: VERSION,
}).pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain());
