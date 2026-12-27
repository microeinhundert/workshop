import { gitRead } from '@microeinhundert/git';
import { Array, Effect, Option } from 'effect';

import type { RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import { commandStart } from '#src/features/git/lib/command-start.ts';
import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { directoriesOf } from '#src/features/worktree/api/checkout-heads.ts';
import { worktreeList } from '#src/features/worktree/api/worktree-list.ts';
import { realPathOf } from '#src/features/worktree/lib/main-checkout-places.ts';
import { lineDecision } from '#src/features/worktree/lib/main-checkout-readings.ts';
import { readingMeter } from '#src/features/worktree/lib/reading-meter.ts';
import type { MainCheckoutCommandsOptions } from '#src/features/worktree/model/main-checkout-commands-options.ts';
import type { Checkouts } from '#src/features/worktree/model/main-checkout-commands.ts';
import { GIT_READ_DEADLINE } from '#src/shared/model/git-deadlines.ts';
import { screenedReadings } from '#src/shared/model/screened-commands.ts';

/**
 * The checkouts of the repository the linked worktree at `cwd` belongs to, each folder resolved: none for a folder in
 * a main checkout or outside a repository, for a worktree of a bare repository, which has no main checkout, and where
 * git cannot list the worktrees or name the calling one, so that the Policy allows rather than refuses what it cannot
 * judge.
 */
const checkoutsOf = Effect.fnUntraced(function* (cwd: string) {
  const directories = yield* directoriesOf(cwd);
  const listed = yield* worktreeList(cwd);
  const top = yield* gitRead(cwd, ['rev-parse', '--show-toplevel'], GIT_READ_DEADLINE).pipe(Effect.orElseSucceed(Option.none<string>));

  const linked = Option.exists(directories, ({ commonDirectory, gitDirectory }) => {
    return gitDirectory !== commonDirectory;
  });

  const main = Option.filter(Option.flatMap(listed, Array.head), (entry) => {
    return !entry.bare;
  });

  if (!linked || Option.isNone(main) || Option.isNone(top) || Option.isNone(listed)) {
    return Option.none<Checkouts>();
  }

  const checkouts: Checkouts = {
    mainRoot: yield* realPathOf(main.value.folder),
    worktree: yield* realPathOf(top.value),
    worktrees: yield* Effect.forEach(
      Array.drop(listed.value, 1),
      ({ folder }) => {
        return realPathOf(folder);
      },
      {
        concurrency: 1,
      },
    ),
  };

  return Option.some(checkouts);
});

/**
 * The Bash command line of a `PreToolUse` call; none for any other call.
 */
const commandLineOf = (input: HookInput) => {
  return Option.flatMap(Option.liftPredicate(input, HookInputSchema.isAnyOf(['PreToolUse'])), (call) => {
    return call.toolInput.command;
  });
};

/**
 * The rule of `main-checkout-commands` (`main-checkout-commands-constructor.ts`): decides a Bash call from a linked
 * worktree by the folders its commands run in. It judges the line as it is written, then through the shells it may
 * leave, and refuses what either reading finds (`lineDecision`), so that following more of the shell never lets a
 * refused line pass. Everything it does with the line takes from one meter, and a line past a bound of it is refused.
 */
export const mainCheckoutCommandsRule = (options: MainCheckoutCommandsOptions): RuleRun => {
  return Effect.fn('mainCheckoutCommandsRule')(function* (input) {
    const line = commandLineOf(input);
    const checkouts = yield* checkoutsOf(input.cwd);

    if (Option.isNone(line) || Option.isNone(checkouts)) {
      return DecisionSchema.cases.Allow.make({});
    }

    const start = yield* commandStart(input.cwd);
    const meter = yield* readingMeter;
    const { possible, written } = screenedReadings(line.value, start, meter);

    return yield* lineDecision([written, possible], {
      checkouts: checkouts.value,
      meter,
      options,
    });
  });
};
