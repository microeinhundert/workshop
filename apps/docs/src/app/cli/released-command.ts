import { workspaceRoot } from '@microeinhundert/workspaces';
import { Console, Effect } from 'effect';
import { Command } from 'effect/cli';
import { FetchHttpClient } from 'effect/http';

import { releasedBuilds } from '#src/app/cli/released-builds.ts';
import { docsBasePath } from '#src/app/vite/site-location.ts';
import { npmRegistry } from '#src/shared/api/npm-registry.ts';
import { builtAtCommit } from '#src/shared/api/release-checkout.ts';

/**
 * Makes the built docs of the workspace this package belongs to describe the
 * versions npm's `latest` names, and prints what became of each package's sub-site.
 */
const releasedFromWorkspace = Effect.fn('releasedFromWorkspace')(function* () {
  const root = yield* workspaceRoot(import.meta.dirname);
  const registry = yield* npmRegistry;
  const basePath = yield* docsBasePath;

  const lines = yield* releasedBuilds({
    basePath,
    build: (request) => {
      return builtAtCommit(root, request);
    },
    registry,
    root,
  });

  yield* Effect.forEach(
    lines,
    (line) => {
      return Console.log(line);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * `released`: rebuilds each package's docs from the commit its latest release was published from, before `assemble`.
 */
export const releasedCommand = Command.make('released', {}, releasedFromWorkspace).pipe(
  Command.withDescription("Build each package's docs from the commit npm's latest was published from, under DOCS_BASE_PATH, before assemble"),
  Command.provide(FetchHttpClient.layer),
);
