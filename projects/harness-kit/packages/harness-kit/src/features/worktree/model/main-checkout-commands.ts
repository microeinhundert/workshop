// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Array, Data, Effect, type Path, Schema } from 'effect';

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
  paths: Schema.Literals(['ignore', 'refuse'])
    .annotate({
      description:
        "What the Policy answers for a command that runs outside the main checkout but names a path in its own files, as an argument (`cat /repo/src/a.ts`, `--outDir=/repo/dist`, `../../src`) or a redirection (`> /repo/notes.txt`): `ignore` judges only the folders commands run in, `refuse` answers as `decision` says, with the same path in the worktree as the fix. The main checkout's git dir, a worktree and any path outside the repository stay allowed (`ignore` when absent).",
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed<'ignore'>('ignore'))),
  unknown: Schema.Literals(['allow', 'refuse'])
    .annotate({
      description:
        'What the Policy answers for a command it cannot judge (a folder named by a variable, a command substitution or `cd -`, a line that ends somewhere it cannot follow, a line the parser reads only in part): `allow` lets it through, `refuse` answers as `decision` says, with a fix that names a form it can judge, such as the folder written as an absolute path (`allow` when absent).',
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed<'allow'>('allow'))),
});

/**
 * The options of the main-checkout-commands Policy.
 */
export type MainCheckoutCommandsOptions = typeof MainCheckoutCommandsOptionsSchema.Type;

/**
 * The ways the local options loosen the central ones: `ask` where the central ones deny, `allow` where they refuse a
 * command they cannot judge, and `ignore` where they refuse a path in the main checkout a command names.
 */
export const mainCheckoutCommandsLoosenings = (central: MainCheckoutCommandsOptions, local: MainCheckoutCommandsOptions) => {
  const decision = central.decision === 'deny' && local.decision === 'ask' ? ['decision: ask in place of deny'] : [];
  const unknown = central.unknown === 'refuse' && local.unknown === 'allow' ? ['unknown: allow in place of refuse'] : [];
  const paths = central.paths === 'refuse' && local.paths === 'ignore' ? ['paths: ignore in place of refuse'] : [];

  return [...decision, ...unknown, ...paths];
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
const answered = (decision: MainCheckoutCommandsOptions['decision'], reason: string, fix: string): Decision => {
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
    return `\`${command}\` names ${path}, in`;
  },
  Opens: ({ path }) => {
    return `This line writes to or reads ${path}, in`;
  },
  Runs: ({ command }) => {
    return `\`${command}\` runs in`;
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

/**
 * What the Policy cannot judge in a line: a command whose folder it cannot follow, with the same command in the
 * worktree's root; a line that leaves the shell in a folder it cannot follow; a line the parser reads only in part; or
 * one that costs more to read than a reading may.
 */
export type Unjudged = Data.TaggedEnum<{
  readonly End: {
    readonly worktree: string;
  };
  readonly Folder: {
    readonly command: string;
    readonly fix: string;
    readonly worktree: string;
  };
  /**
   * A line that reaches a bound of its reading, the work it may cost or the time it may take, or that nests or grows
   * past what the call stack or a string holds. No answer was found in time, so none may be taken for an Allow.
   */
  readonly Limit: {
    readonly worktree: string;
  };
  readonly Partial: {
    readonly worktree: string;
  };
}>;

/**
 * Builds and matches what the Policy cannot judge.
 */
export const Unjudged = Data.taggedEnum<Unjudged>();

/**
 * What to do about a line the parser cannot read whole.
 */
const SIMPLER_LINE = 'put the script in a file and run it with one plain command (bash <file>), or split the line into simpler commands';

/**
 * The Decision for a line the Policy cannot judge from the worktree, with `unknown: "refuse"`, and under either value
 * of it for a line past a limit: a refusal, or a question with the decision `ask`, whose fix names a form of the line
 * the Policy can follow.
 */
export const unjudgedDecision = (decision: MainCheckoutCommandsOptions['decision'], unjudged: Unjudged): Decision => {
  const cannot = `so the Policy cannot tell whether it reaches the main checkout from the worktree ${unjudged.worktree}.`;

  return Unjudged.$match(unjudged, {
    End: ({ worktree }) => {
      return answered(
        decision,
        `This line leaves the shell in a folder a variable, a command substitution, \`cd -\` or a script it runs names, where the next call starts, ${cannot}`,
        `write the folder as an absolute path, or end the line with cd ${worktree}`,
      );
    },
    Folder: ({ command, fix }) => {
      return answered(
        decision,
        `\`${command}\` runs in a folder a variable, a command substitution, \`cd -\` or a script it runs names, ${cannot}`,
        `write the folder as an absolute path, such as ${fix} (after a script the line sources, write that cd after it)`,
      );
    },
    Limit: () => {
      return answered(decision, `This command line costs too much to read (it runs too much, grows too long or nests too deeply), ${cannot}`, SIMPLER_LINE);
    },
    Partial: () => {
      return answered(decision, `The parser reads only part of this command line, ${cannot}`, SIMPLER_LINE);
    },
  });
};
