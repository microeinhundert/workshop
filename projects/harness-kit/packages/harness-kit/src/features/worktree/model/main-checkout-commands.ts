// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Array, Effect, type Path, Schema } from 'effect';

import { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';
import { liesWithin } from '#src/shared/model/path-containment.ts';

/**
 * The options of the main-checkout-commands Policy, as a configuration writes them. Each option's meaning and default
 * are on the option itself, its `description` annotation and decoding default, which the reference (`optionsReference`)
 * and the docs site's option tables render.
 */
export const MainCheckoutCommandsOptionsSchema = Schema.Struct({
  decision: Schema.Literals(['ask', 'deny'])
    .annotate({
      description: 'What the Policy answers for a command that runs in the main checkout: `deny` refuses it, `ask` lets the user confirm it (`deny` when absent).',
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed<'deny'>('deny'))),
});

/**
 * The options of the main-checkout-commands Policy.
 */
export type MainCheckoutCommandsOptions = typeof MainCheckoutCommandsOptionsSchema.Type;

/**
 * The ways the local options loosen the central ones: `ask` where the central ones deny.
 */
export const mainCheckoutCommandsLoosenings = (central: MainCheckoutCommandsOptions, local: MainCheckoutCommandsOptions) => {
  if (central.decision === 'deny' && local.decision === 'ask') {
    return ['decision: ask in place of deny'];
  }

  return Array.empty<string>();
};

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
export const inMainCheckout = (path: Path.Path, folder: string, { mainRoot, worktree, worktrees }: Checkouts) => {
  return (
    liesWithin(path, folder, mainRoot) &&
    !Array.some([worktree, ...worktrees], (linked) => {
      return linked !== mainRoot && liesWithin(path, folder, linked);
    })
  );
};

/**
 * What is wrong with a command, as the refusal tells it.
 */
interface MainCheckoutCommand {
  /**
   * The command, its words quoted as a shell reads them.
   */
  readonly command: string;
  /**
   * The same command aimed at the worktree, as the fix says it.
   */
  readonly fix: string;
  /**
   * Whether the command is a `cd` or `pushd` that ends the line in the main checkout, rather than one that runs there.
   */
  readonly leaves: boolean;
  readonly mainRoot: string;
  readonly worktree: string;
}

/**
 * The Decision for a command that runs in the main checkout: a refusal, or a question with the decision `ask`, that
 * names the command, the main checkout and the same command aimed at the worktree.
 */
export const mainCheckoutDecision = (decision: MainCheckoutCommandsOptions['decision'], found: MainCheckoutCommand): Decision => {
  const where = found.leaves ? 'leaves the shell in' : 'runs in';
  const reason = `\`${found.command}\` ${where} the main checkout (${found.mainRoot}) from the worktree ${found.worktree}, whose files the session and other agents are working on.`;

  if (decision !== 'ask') {
    return DecisionSchema.cases.Deny.make({
      fix: found.fix,
      reason,
    });
  }

  return DecisionSchema.cases.Ask.make({
    reason: `${reason} Run it in the worktree instead: ${found.fix}`,
  });
};
