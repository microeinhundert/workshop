import { Array, Function, Option } from 'effect';

import { endLine } from '#src/features/codegraph/model/codegraph-build.ts';
import { commandSpan, shellWord, shownName } from '#src/shared/model/printed-text.ts';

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
