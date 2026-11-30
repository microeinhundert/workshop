import { Array, Duration, Schema } from 'effect';

import type { CodeGraphSyncFailed } from '#src/features/codegraph/model/codegraph-failures.ts';

/**
 * The options of the codegraph Policy, as a configuration writes them; each is optional:
 *
 * - `bin`: the `codegraph` command, relative to the checkout the session works in or absolute (default
 *   `node_modules/.bin/codegraph`, the checkout's own pinned one).
 * - `deadlineMillis`: how long the sync may take before the session starts without it (default 6000).
 * - `context`: whether a synced index adds the context that tells the agent to ask CodeGraph first (default `true`);
 *   a skipped or failed sync is reported either way.
 * - `installCommand`: the command the skip note tells the agent to run (default `npm ci`).
 */
export const CodeGraphOptionsSchema = Schema.Struct({
  bin: Schema.optionalKey(Schema.NonEmptyString),
  context: Schema.optionalKey(Schema.Boolean),
  deadlineMillis: Schema.optionalKey(Schema.Int.check(Schema.isGreaterThan(0))),
  installCommand: Schema.optionalKey(Schema.NonEmptyString),
});

/**
 * The options of the codegraph Policy.
 */
export type CodeGraphOptions = typeof CodeGraphOptionsSchema.Type;

/**
 * The codegraph options with their defaults filled in.
 */
export interface CodeGraphSettings {
  readonly bin: string;
  readonly context: boolean;
  readonly deadline: Duration.Duration;
  readonly installCommand: string;
}

/**
 * The `codegraph` command when the options name none: the checkout's own pinned one.
 */
const DEFAULT_BIN = 'node_modules/.bin/codegraph';

/**
 * How long the sync may take when the options name no time.
 */
const DEFAULT_DEADLINE_MILLIS = 6000;

/**
 * The install command when the options name none.
 */
const DEFAULT_INSTALL_COMMAND = 'npm ci';

/**
 * The settings for the given options, defaults filled in.
 */
export const codeGraphSettings = (options: CodeGraphOptions): CodeGraphSettings => {
  return {
    bin: options.bin ?? DEFAULT_BIN,
    context: options.context ?? true,
    deadline: Duration.millis(options.deadlineMillis ?? DEFAULT_DEADLINE_MILLIS),
    installCommand: options.installCommand ?? DEFAULT_INSTALL_COMMAND,
  };
};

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
 * The session context when the index of the repository at `root` could not be synced; with `ask`, also how to ask
 * CodeGraph.
 */
export const unsyncedContext = (root: string, failure: CodeGraphSyncFailed, ask: boolean) => {
  const steps = [`CodeGraph could not sync its index of ${root} at session start (${failure.message}).`, `Run \`npx codegraph sync\` in ${root}, or \`npx codegraph init --yes\` when it has no index, before relying on it.`];

  return Array.join(ask ? [...steps, howToAsk(root)] : steps, ' ');
};

/**
 * The one-line session context when the checkout at `root` has no `codegraph` at `bin`, as a git worktree without its
 * own `node_modules`: the sync is skipped.
 */
export const skippedContext = (root: string, bin: string, installCommand: string) => {
  return `CodeGraph sync skipped: ${root} has no ${bin}. Run \`${installCommand}\` in ${root}, then \`npx codegraph sync\`.`;
};
