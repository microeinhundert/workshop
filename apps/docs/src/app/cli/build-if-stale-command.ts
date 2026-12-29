import { Command } from 'effect/cli';

import { buildSiteIfStale } from '#src/app/vite/site-build.ts';

/**
 * `build-if-stale`: the `pretest` step of every project's docs app, run in the app's folder.
 */
export const buildIfStaleCommand = Command.make('build-if-stale', {}, () => {
  return buildSiteIfStale('.');
}).pipe(Command.withDescription('Build the pages of the docs app in the working directory where they are missing or older than their sources'));
