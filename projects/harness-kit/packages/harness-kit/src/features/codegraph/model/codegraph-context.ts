// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Array, Duration, Function, Option, Schema } from 'effect';

import { endLine } from '#src/features/codegraph/model/codegraph-build.ts';
import { sessionStartDeadline } from '#src/features/session/model/session-start-deadline.ts';
import { commandSpan, shellWord, shownName } from '#src/shared/model/printed-text.ts';

/**
 * The options of the codegraph Policy, as a configuration writes them. Each option's meaning and default are on the
 * option itself, in its `description` annotation, which the reference (`optionsReference`) and the docs site's option
 * tables render; `codeGraphSettings` fills in the defaults.
 */
export const CodeGraphOptionsSchema = Schema.Struct({
  bin: Schema.optionalKey(
    Schema.NonEmptyString.annotate({
      description: "The `codegraph` command, relative to the checkout the session works in or absolute; `node_modules/.bin/codegraph`, the checkout's own, when absent.",
      examples: ['node_modules/.bin/codegraph'],
    }),
  ),
  context: Schema.optionalKey(
    Schema.Boolean.annotate({
      description: 'Whether a synced index adds the context that tells the agent to ask CodeGraph first (`true` when absent); a skipped or failed sync is reported either way.',
    }),
  ),
  deadlineMillis: Schema.optionalKey(
    Schema.Int.check(Schema.isGreaterThan(0)).annotate({
      description: 'How long the sync may take, in milliseconds, before the session starts (or stops) without it (6000 when absent).',
    }),
  ),
  debounceMillis: Schema.optionalKey(
    Schema.Int.check(Schema.isGreaterThan(0)).annotate({
      description: 'How long after a sync at a stop the next stop of the session skips the sync, in milliseconds (60000 when absent); it applies only with `syncAtStop`.',
    }),
  ),
  installCommand: Schema.optionalKey(
    Schema.NonEmptyString.annotate({
      description: "The command the skip note tells the agent to run; the project's package manager's (`npm ci`, `pnpm install --frozen-lockfile`) when absent.",
      examples: ['npm ci'],
    }),
  ),
  syncAtStop: Schema.optionalKey(
    Schema.Boolean.annotate({
      description: "Whether a stop of a session that touched files syncs the checkout's index, so the next session or subagent reads it current without a CodeGraph MCP server watching it (`false` when absent); a failed sync lets the stop through.",
    }),
  ),
});

/**
 * The options of the codegraph Policy.
 */
export type CodeGraphOptions = typeof CodeGraphOptionsSchema.Type;

/**
 * The codegraph options with their defaults filled in; the install command only where the options name one, since the
 * default is the project's package manager's.
 */
export interface CodeGraphSettings {
  readonly bin: string;
  readonly context: boolean;
  readonly deadline: Duration.Duration;
  readonly debounce: Duration.Duration;
  readonly installCommand: Option.Option<string>;
  readonly syncAtStop: boolean;
}

/**
 * The `codegraph` command when the options name none: the checkout's own pinned one.
 */
const DEFAULT_BIN = 'node_modules/.bin/codegraph';

/**
 * How long after a sync at a stop the next stop skips it when the options name no time.
 */
const DEFAULT_DEBOUNCE = Duration.minutes(1);

/**
 * The debounce time of the options: `debounceMillis` where they give it, else {@link DEFAULT_DEBOUNCE}.
 */
const debounceOf = (debounceMillis: Option.Option<number>) => {
  return Option.match(debounceMillis, {
    onNone: Function.constant(DEFAULT_DEBOUNCE),
    onSome: Duration.millis,
  });
};

/**
 * The settings for the given options, defaults filled in.
 */
export const codeGraphSettings = (options: CodeGraphOptions): CodeGraphSettings => {
  return {
    bin: options.bin ?? DEFAULT_BIN,
    context: options.context ?? true,
    deadline: sessionStartDeadline(Option.fromUndefinedOr(options.deadlineMillis)),
    debounce: debounceOf(Option.fromUndefinedOr(options.debounceMillis)),
    installCommand: Option.fromUndefinedOr(options.installCommand),
    syncAtStop: options.syncAtStop ?? false,
  };
};

/**
 * How the agent runs CodeGraph's command line: through the project's package manager (`npx`, `pnpm exec`, `bunx`), or,
 * where it is not known, as `codegraph` run by it.
 */
const codegraphCommand = (exec: Option.Option<string>) => {
  return Option.match(exec, {
    onNone: Function.constant('codegraph'),
    onSome: (runner) => {
      return `${runner} codegraph`;
    },
  });
};

/**
 * How the agent asks CodeGraph a structural question in the repository at `root`, running its command line with the
 * given program runner, and pointing the MCP tool at `root`, since its server may serve another checkout.
 */
const howToAsk = (root: string, exec: Option.Option<string>) => {
  const codegraph = codegraphCommand(exec);

  return Array.join(
    [
      'For structural questions (how something works, what calls a function, what a change would break), ask CodeGraph before grepping or reading files:',
      `the codegraph_explore MCP tool, or, where that tool is not loaded, \`${codegraph} explore "<question>"\` run in ${shownName(root)}.`,
      `Its MCP server answers for the checkout it was started in, which for an agent in a git worktree is another one: pass \`projectPath: "${shownName(root)}"\` to codegraph_explore so it reads this checkout's index.`,
      `Without the MCP server no file watcher keeps the index current: after editing files, run \`${codegraph} sync\` there before the next CLI query.`,
    ],
    ' ',
  );
};

/**
 * The session context once the index of the repository at `root` is synced; `exec` runs the project's programs.
 */
export const syncedContext = (root: string, exec: string) => {
  return `CodeGraph indexes ${shownName(root)} and its index was synced at session start. ${howToAsk(root, Option.some(exec))}`;
};

/**
 * How a context for an unsynced index reads.
 */
interface UnsyncedWording {
  /**
   * Whether the context also says how to ask CodeGraph.
   */
  readonly ask: boolean;
  /**
   * Runs the project's programs, where the check got as far as naming it.
   */
  readonly exec: Option.Option<string>;
}

/**
 * The session context when the index of the repository at `root` could not be synced, for the given reason, worded as
 * `wording` says.
 */
export const unsyncedContext = (root: string, reason: string, { ask, exec }: UnsyncedWording) => {
  const codegraph = codegraphCommand(exec);
  const runner = Option.isNone(exec) ? " with the project's program runner (`npx`, `pnpm exec` or `bunx`)" : '';
  const steps = [`CodeGraph could not sync its index of ${shownName(root)} at session start (${reason}).`, `Run \`${codegraph} sync\` in ${shownName(root)}, or \`${codegraph} init --yes\` when it has no index${runner}, before relying on it.`];

  return Array.join(ask ? [...steps, howToAsk(root, exec)] : steps, ' ');
};

/**
 * How the notes say that the running process `pid` holds the lock of the index: most likely the CodeGraph MCP server,
 * which keeps the index current while it runs. Never with the advice to `codegraph unlock`, which breaks a live lock.
 */
export const heldBy = (pid: number) => {
  return `locked by a running process (PID ${pid}, most likely the CodeGraph MCP server, which keeps the index current while it runs)`;
};

/**
 * How the notes say that the lock of a process that is gone remains although the kit removed it once: the holder is
 * known to be gone, so `codegraph unlock` is the way to clear it, and the sync follows. Both take the folder they run
 * in where they name none, for a checkout whose path cannot be printed.
 */
const staleLockAdvice = (root: string, exec: Option.Option<string>) => {
  const codegraph = codegraphCommand(exec);

  const steps = Option.match(shellWord(root), {
    onNone: () => {
      return `in that checkout, run ${commandSpan(`${codegraph} unlock`)}, then ${commandSpan(`${codegraph} sync`)}`;
    },
    onSome: (word) => {
      return `run ${commandSpan(`${codegraph} unlock ${word}`)}, then ${commandSpan(`${codegraph} sync ${word}`)}`;
    },
  });

  return `The lock of a process that is gone remains: ${steps}.`;
};

/**
 * The session context when the sync of the index at `root` was turned away by a lock whose process is gone and that
 * remains after the one `codegraph unlock` of the kit, for the given reason, worded as `wording` says.
 */
export const staleLockContext = (root: string, reason: string, { ask, exec }: UnsyncedWording) => {
  const steps = [`CodeGraph could not sync its index of ${shownName(root)} at session start (${reason}).`, staleLockAdvice(root, exec), 'Do this before relying on it.'];

  return Array.join(ask ? [...steps, howToAsk(root, exec)] : steps, ' ');
};

/**
 * The context of a call of `codegraph_explore` let through although the sync of the index of the checkout at `root` was
 * turned away by a lock whose process is gone and that remains after the one `codegraph unlock` of the kit.
 */
export const staleLockIndexContext = (root: string, reason: string, exec: string) => {
  return `CodeGraph could not sync its index of ${shownName(root)} (${reason}). codegraph_explore answers from the index as its last sync left it. ${staleLockAdvice(root, Option.some(exec))}`;
};

/**
 * The context of a call of `codegraph_explore` let through although the sync of the index of the checkout at `root` was
 * turned away by the lock of the running process `pid` ({@link heldBy}); the lock is not for the agent to remove, and
 * the next call syncs again.
 */
export const lockedIndexContext = (root: string, pid: number) => {
  return `CodeGraph did not sync its index of ${shownName(root)}: it is ${heldBy(pid)}. codegraph_explore answers from the index as its last sync left it; the lock is not for you to remove, and the next call syncs again.`;
};

/**
 * The session context when the sync of the index of the repository at `root` was turned away by the lock of the running
 * process `pid`, worded as `wording` says. The process is most likely the CodeGraph MCP server, which keeps the index
 * current while it runs; the lock is not for the agent to remove (`codegraph unlock` breaks it without asking whether
 * its holder lives), and the sync runs again at the next session start.
 */
export const lockedContext = (root: string, pid: number, { ask, exec }: UnsyncedWording) => {
  const steps = [`CodeGraph did not sync its index of ${shownName(root)} at session start: it is ${heldBy(pid)}.`, 'The sync runs again at the next session start.'];

  return Array.join(ask ? [...steps, howToAsk(root, exec)] : steps, ' ');
};

/**
 * How the context for an index being built reads.
 */
interface BuildingWording {
  /**
   * Whether the context also says how to ask CodeGraph once the build ends.
   */
  readonly ask: boolean;
  /**
   * Runs the project's programs.
   */
  readonly exec: string;
  /**
   * Whether this hook call began the build, rather than an earlier one.
   */
  readonly started: boolean;
}

/**
 * The session context while CodeGraph builds the index of the checkout at `root` in the background, its output in the
 * log at `log`, worded as `wording` says.
 */
export const buildingContext = (root: string, log: string, { ask, exec, started }: BuildingWording) => {
  const codegraph = codegraphCommand(Option.some(exec));

  const opening = started
    ? `CodeGraph has no index of ${shownName(root)} yet, so harness-kit started \`${codegraph} init --yes\` there in the background, without waiting for it`
    : `CodeGraph is still building its index of ${shownName(root)} in the background, started by an earlier hook call`;

  const steps = [`${opening}; its output goes to ${shownName(log)}.`, `Until the log's last line reads "${endLine('0')}", CodeGraph cannot answer here: search the code without it.`];

  return Array.join(ask ? [...steps, howToAsk(root, Option.some(exec))] : steps, ' ');
};

/**
 * The name Claude Code gives the CodeGraph MCP server's `codegraph_explore` tool, registered as the `codegraph` server.
 */
export const CODEGRAPH_EXPLORE_TOOL = 'mcp__codegraph__codegraph_explore';

/**
 * What a refusal of a call of `codegraph_explore` says: what is wrong and the step that clears it.
 */
export interface ExploreRefusal {
  readonly fix: string;
  readonly reason: string;
}

/**
 * The step that ends with a call of `codegraph_explore` that reads the index of the checkout at `root`.
 */
const askAgain = (root: string) => {
  return `call codegraph_explore again with \`projectPath: "${shownName(root)}"\``;
};

/**
 * The refusal of a call of `codegraph_explore` from an agent in the checkout at `root` that would read the index of
 * `served`, the checkout its MCP server was started in.
 */
export const otherCheckoutRefusal = (served: string, root: string): ExploreRefusal => {
  return {
    fix: `Call codegraph_explore again with \`projectPath: "${shownName(root)}"\`.`,
    reason: `codegraph_explore answers from the index of ${shownName(served)}, the checkout its MCP server was started in, not of ${shownName(root)}, the checkout this agent works in.`,
  };
};

/**
 * The build of the index of a checkout without one, as the codegraph Policy found it.
 */
export interface PendingBuild {
  /**
   * Says that the index is being built, or that the last build failed and how to build it by hand.
   */
  readonly context: string;
  /**
   * Whether the last build failed.
   */
  readonly failed: boolean;
}

/**
 * The refusal of a call of `codegraph_explore` for the checkout at `root` while it has no index, with the `pending`
 * build's context: wait for a build that runs; build it by hand, with `exec` running the project's programs, where the
 * last build failed.
 */
export const unindexedRefusal = (root: string, pending: PendingBuild, exec: string): ExploreRefusal => {
  return {
    fix: pending.failed ? `Build the index by hand with \`${exec} codegraph init --yes\` in ${shownName(root)}, then ${askAgain(root)}.` : `Search the code without CodeGraph until the build ends, then ${askAgain(root)}.`,
    reason: pending.context,
  };
};

/**
 * The refusal of a call of `codegraph_explore` for the checkout at `root`, which has no index, when its check could not
 * finish, for the given reason: letting it through would read another checkout's index.
 */
export const uncheckedRefusal = (root: string, reason: string): ExploreRefusal => {
  return {
    fix: `Run \`codegraph init --yes\` in ${shownName(root)} with the project's program runner (\`npx\`, \`pnpm exec\` or \`bunx\`), then ${askAgain(root)}.`,
    reason: `CodeGraph could not check its index of ${shownName(root)} (${reason}) and cannot tell that it has one, so codegraph_explore would answer from another checkout's index.`,
  };
};

/**
 * The refusal of a call of `codegraph_explore` for the checkout at `root`, which has no `codegraph` at `bin` to build
 * its own index with; `install` and `exec` are the project's install command and program runner.
 */
export const uninstalledRefusal = (root: string, bin: string, manager: { readonly exec: string; readonly install: string }): ExploreRefusal => {
  return {
    fix: `Run \`${manager.install}\` in ${shownName(root)}, then \`${manager.exec} codegraph init --yes\` there.`,
    reason: `${shownName(root)} has no ${bin} to build its own CodeGraph index with, so codegraph_explore would answer from another checkout's index.`,
  };
};

/**
 * The context of a call of `codegraph_explore` let through although the index of the checkout at `root` could not be
 * synced, for the given reason; `exec` runs the project's programs, where the check got as far as naming it.
 */
export const staleIndexContext = (root: string, reason: string, exec: Option.Option<string>) => {
  return `CodeGraph could not sync its index of ${shownName(root)} (${reason}). codegraph_explore answers from the index as its last sync left it: run \`${codegraphCommand(exec)} sync\` in ${shownName(root)} to bring it up to date.`;
};

/**
 * The one-line session context when the checkout at `root` has no `codegraph` at `bin`, as a git worktree without its
 * own `node_modules`: the sync is skipped. `install` and `exec` are the project's install command and program runner.
 */
export const skippedContext = (root: string, bin: string, manager: { readonly exec: string; readonly install: string }) => {
  return `CodeGraph sync skipped: ${shownName(root)} has no ${bin}. Run \`${manager.install}\` in ${shownName(root)}, then \`${manager.exec} codegraph sync\`.`;
};
