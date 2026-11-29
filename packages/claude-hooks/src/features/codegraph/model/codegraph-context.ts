import { Array } from 'effect';

import type { CodeGraphSyncFailed } from '#src/shared/model/hook-failures.ts';

/**
 * How the agent asks CodeGraph a structural question in the repository at `root`.
 */
const howToAsk = (root: string) => {
  return Array.join(
    [
      'For structural questions (how something works, what calls a function, what a change would break), ask CodeGraph before grepping or reading files:',
      `the codegraph_explore MCP tool, or, where that tool is not loaded, \`npx codegraph explore "<question>"\` run in ${root}.`,
      'Without the MCP server no file watcher keeps the index current: after editing files, run `npx codegraph sync` there before the next CLI query.',
    ],
    ' ',
  );
};

/**
 * The session context once the index of the repository at `root` is synced.
 */
export const syncedContext = (root: string) => {
  return `CodeGraph indexes ${root} and its index was synced at session start. ${howToAsk(root)}`;
};

/**
 * The session context when the index of the repository at `root` could not be synced.
 */
export const unsyncedContext = (root: string, failure: CodeGraphSyncFailed) => {
  return Array.join([`CodeGraph could not sync its index of ${root} at session start (${failure.message}).`, `Run \`npx codegraph sync\` in ${root}, or \`npx codegraph init --yes\` when it has no index, before relying on it.`, howToAsk(root)], ' ');
};

/**
 * The one-line session context when the checkout at `root` has no CodeGraph installed, as a git worktree without its
 * own `node_modules`: the sync is skipped.
 */
export const skippedContext = (root: string) => {
  return `CodeGraph sync skipped: ${root} has no node_modules/.bin/codegraph. Run \`npm ci\` in ${root}, then \`npx codegraph sync\`.`;
};
