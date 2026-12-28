import { Array, Data, type Path } from 'effect';

import { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';
import type { MainCheckoutCommandsOptions } from '#src/features/worktree/model/main-checkout-commands-options.ts';
import { liesWithin } from '#src/shared/model/path-containment.ts';
import { commandSpan } from '#src/shared/model/printed-text.ts';

/**
 * The checkouts of one repository, as a worktree agent's call sees them: the main checkout, the calling worktree and
 * the linked worktrees git registers.
 */
export interface Checkouts {
  readonly mainRoot: string;
  readonly worktree: string;
  readonly worktrees: readonly string[];
}

/**
 * Whether a command's folder lies in the main checkout's own files: inside the main checkout, and inside neither the
 * calling worktree, even where git's list misses it, nor any other linked worktree (which usually live below the main
 * checkout, under `.claude/worktrees/`).
 */
export const isInMainCheckout = (path: Path.Path, folder: string, { mainRoot, worktree, worktrees }: Checkouts) => {
  return (
    liesWithin(path, folder, mainRoot) &&
    !Array.some([worktree, ...worktrees], (linked) => {
      return linked !== mainRoot && liesWithin(path, folder, linked);
    })
  );
};

/**
 * How a line reaches the main checkout: a command that runs there, a command that names a path there, a redirection
 * that opens a file there, or the line leaving the shell there, where the next call starts.
 */
export type Reached = Data.TaggedEnum<{
  readonly Leaves: {
    /**
     * The folder of the main checkout the line leaves the shell in.
     */
    readonly folder: string;
  };
  readonly Names: {
    /**
     * The command, its words quoted as a shell reads them.
     */
    readonly command: string;
    /**
     * The first path in the main checkout it names, resolved.
     */
    readonly path: string;
  };
  readonly Opens: {
    /**
     * The file in the main checkout a redirection opens.
     */
    readonly path: string;
  };
  readonly Runs: {
    /**
     * The command, its words quoted as a shell reads them.
     */
    readonly command: string;
  };
}>;

/**
 * Builds and matches the ways a line reaches the main checkout.
 */
export const Reached = Data.taggedEnum<Reached>();

/**
 * What is wrong with a line, as the refusal tells it.
 */
interface MainCheckoutCommand {
  /**
   * The same line aimed at the worktree, as the fix says it.
   */
  readonly fix: string;
  readonly mainRoot: string;
  readonly reached: Reached;
  readonly worktree: string;
}

/**
 * The Decision with the given reason and fix: a refusal, or a question with the decision `ask`, which carries the fix
 * in its reason.
 */
export const answered = (decision: MainCheckoutCommandsOptions['decision'], reason: string, fix: string): Decision => {
  if (decision !== 'ask') {
    return DecisionSchema.cases.Deny.make({
      fix,
      reason,
    });
  }

  return DecisionSchema.cases.Ask.make({
    reason: `${reason} Instead: ${fix}`,
  });
};

/**
 * What a reason says reaches the main checkout.
 */
const reaching: (reached: Reached) => string = Reached.$match({
  Leaves: ({ folder }) => {
    return `This line leaves the shell in ${folder}, in`;
  },
  Names: ({ command, path }) => {
    return `${commandSpan(command)} names ${path}, in`;
  },
  Opens: ({ path }) => {
    return `This line writes to or reads ${path}, in`;
  },
  Runs: ({ command }) => {
    return `${commandSpan(command)} runs in`;
  },
});

/**
 * The Decision for a line that reaches the main checkout: a refusal, or a question with the decision `ask`, that names
 * the command or the line, the main checkout and the same line aimed at the worktree.
 */
export const mainCheckoutDecision = (decision: MainCheckoutCommandsOptions['decision'], found: MainCheckoutCommand): Decision => {
  const reason = `${reaching(found.reached)} the main checkout (${found.mainRoot}) from the worktree ${found.worktree}, whose files the session and other agents are working on.`;

  return answered(decision, reason, found.fix);
};
