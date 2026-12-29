import { Data, Function, Match } from 'effect';

import type { Decision } from '#src/features/hook/model/decision.ts';
import type { MainCheckoutCommandsOptions } from '#src/features/worktree/model/main-checkout-commands-options.ts';
import { answered } from '#src/features/worktree/model/main-checkout-commands.ts';
import { commandSpan } from '#src/shared/model/printed-text.ts';

/**
 * What a line reached before its reading or its judgement was done: the time both may take, the work both may cost, or
 * what the engine holds (the call stack, on a line nested too deeply, a string, a pattern).
 */
export type ReadingBound = 'deadline' | 'nesting' | 'work';

/**
 * What the Policy cannot judge in a line: a command whose folder it cannot follow, with the
 * same command in the worktree's root; a line that leaves the shell in a folder it cannot
 * follow; a line the parser reads only in part; or one that reaches a bound of its reading.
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
   * A line that reaches a bound while it is parsed, walked or judged. What the rest of
   * it does was not seen, so it may not be taken for an Allow, whatever `unknown` says.
   */
  readonly Limit: {
    readonly bound: ReadingBound;
    readonly worktree: string;
  };
  /**
   * A line with a part the parser could not read, such as a quote that never closes, and the commands around it.
   */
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
 * What to do about a line past a bound. It names no shorter line, which may well reach the bound again, and the tool
 * that writes the file, since a heredoc that held the script would be as costly as the line.
 */
const SCRIPT_FILE = 'put the script in a file with the Write tool, not with a heredoc, and run it with one plain command (bash <file>)';

/**
 * What a reason says of a line that reached a bound.
 */
const reachedBound = (bound: ReadingBound) => {
  return Match.value(bound).pipe(
    Match.when('deadline', Function.constant('takes too long to read (more than three seconds)')),
    Match.when('nesting', Function.constant('nests too deeply or grows too long to read')),
    Match.when('work', Function.constant('costs too much to read (it expands to more, or nests more scripts, than the Policy follows in one line)')),
    Match.exhaustive,
  );
};

/**
 * The Decision for a line the Policy cannot judge from the worktree, with
 * `unknown: "refuse"`, and under either value of it for a line past a bound: a refusal, or a
 * question with the decision `ask`, whose fix names a form of the line the Policy can follow.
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
        `${commandSpan(command)} runs in a folder a variable, a command substitution, \`cd -\` or a script it runs names, ${cannot}`,
        `write the folder as an absolute path, such as ${fix} (after a script the line sources, write that cd after it)`,
      );
    },
    Limit: ({ bound }) => {
      return answered(decision, `This command line ${reachedBound(bound)}, ${cannot}`, SCRIPT_FILE);
    },
    Partial: () => {
      return answered(decision, `The parser reads only part of this command line, ${cannot}`, SIMPLER_LINE);
    },
  });
};
