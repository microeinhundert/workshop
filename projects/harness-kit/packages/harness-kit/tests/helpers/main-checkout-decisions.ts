import { Array, ConfigProvider, Effect, Function, Match, Path, pipe, String } from 'effect';

import type { Decision } from '#src/features/hook/model/decision.ts';
import { decide, repositoryWithTwoWorktrees } from '#tests/helpers/main-checkout-world.ts';

/**
 * What the main-checkout-commands Policy answers for a line under each value of `unknown`: `refused` under both,
 * `refused as unknown` under `refuse` alone, `allowed` under both. No case names one setting only, so a line that turns
 * from refused into unknown, which the default lets through, fails its test.
 */
export type LineAnswer = 'allowed' | 'refused' | 'refused as unknown';

/**
 * The answer two Decisions make together, the default's first; any pair no line may give (a line refused by default
 * alone) as it is.
 */
const answerOf = (byDefault: Decision['_tag'], refusing: Decision['_tag']) => {
  return Match.value(`${byDefault}, then ${refusing}`).pipe(
    Match.when('Allow, then Allow', Function.constant('allowed')),
    Match.when('Allow, then Deny', Function.constant('refused as unknown')),
    Match.when('Deny, then Deny', Function.constant('refused')),
    Match.orElse(Function.identity),
  );
};

/**
 * The answer of the Policy for each line, run from a linked worktree under both values of `unknown`: `MAIN` in a line
 * stands for the main checkout, `WORKTREE` for the worktree and `~/MAIN` for the main checkout below the home folder.
 */
export const answersFor = Effect.fnUntraced(function* (lines: readonly string[]) {
  const path = yield* Path.Path;
  const { main, worktree } = yield* repositoryWithTwoWorktrees();

  const environment = ConfigProvider.fromUnknown({
    HOME: path.dirname(main),
  });

  return yield* Effect.forEach(
    lines,
    Effect.fnUntraced(
      function* (line: string) {
        const command = pipe(line, String.replaceAll('~/MAIN', `~/${path.basename(main)}`), String.replaceAll('MAIN', main), String.replaceAll('WORKTREE', worktree));
        const byDefault = yield* decide(worktree, command);

        const refusing = yield* decide(worktree, command, {
          unknown: 'refuse',
        });

        return {
          answer: answerOf(byDefault._tag, refusing._tag),
          line,
        };
      },
      Effect.provideService(ConfigProvider.ConfigProvider, environment),
    ),
    {
      concurrency: 1,
    },
  );
});

/**
 * The lines with the one answer each of them must get, as {@link answersFor} gives them.
 */
export const allAnswered = (lines: readonly string[], answer: LineAnswer) => {
  return Array.map(lines, (line) => {
    return {
      answer,
      line,
    };
  });
};
