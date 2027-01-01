import { Array, Option, Result } from 'effect';

import { LintFlagsRefused, LintLimitExceeded } from '#src/features/source-lint/model/lint-failures.ts';
import { spokenList } from '#src/shared/model/spoken-list.ts';

/**
 * What a lint writes and how far it looks: whether it applies the fixes of the safely fixed checks first, and the
 * commit since which it checks only what has changed, none for the whole of `Source/`.
 */
interface LintReach {
  readonly shouldFix: boolean;
  readonly since: Option.Option<string>;
}

/**
 * What a lint is asked for. The last two are for one that runs unasked, such as at the end of an agent's turn: the most
 * translation units it checks, none for any number, and whether it passes in a checkout that holds no built stage.
 */
export interface LintRequest extends LintReach {
  readonly atMost: Option.Option<number>;
  readonly shouldPassUnbuilt: boolean;
}

/**
 * The translation units a lint is about to check: how many, those in words, the project's folder, and the commit since
 * which a change reaches them, none where they are all of them.
 */
export interface AskedUnits {
  readonly count: number;
  readonly inWords: string;
  readonly root: string;
  readonly since: Option.Option<string>;
}

/**
 * The command that lints so, as a person writes it in the project's folder.
 */
export const lintCommandLine = ({ shouldFix, since }: LintReach) => {
  const flags = [
    ...(shouldFix ? ['--fix'] : []),
    ...Array.map(Option.toArray(since), (base) => {
      return `--since ${base}`;
    }),
  ];

  if (!Array.isReadonlyArrayNonEmpty(flags)) {
    return 'npm run unreal:lint';
  }

  return `npm run unreal:lint -- ${Array.join(flags, ' ')}`;
};

/**
 * Holds a lint that fixes to the flags it takes: fails with `LintFlagsRefused`, which says what to write instead, where
 * it is given one of a lint that runs unasked, which writes to no source.
 */
export const requireFlagsTogether = ({ atMost, shouldFix, shouldPassUnbuilt, since }: LintRequest): Result.Result<void, LintFlagsRefused> => {
  const checkingOnly = [...(shouldPassUnbuilt ? ['--if-built'] : []), ...Option.toArray(Option.as(atMost, '--at-most'))];

  if (!shouldFix || !Array.isReadonlyArrayNonEmpty(checkingOnly)) {
    return Result.void;
  }

  const fix = lintCommandLine({
    shouldFix,
    since,
  });

  return Result.fail(
    LintFlagsRefused.make({
      message: `Leave out ${spokenList(checkingOnly)} with --fix, since a lint at a stop only checks: write \`${fix}\`.`,
    }),
  );
};

/**
 * Holds a lint to the most translation units it may check, any number where none is given: fails with
 * `LintLimitExceeded`, which gives the command that checks them all, where it is about to check more.
 * It fails rather than passes since CI has no engine: units that a stop passes over in silence, nothing would check.
 */
export const requireWithinLimit = ({ count, inWords, root, since }: AskedUnits, atMost: Option.Option<number>): Result.Result<void, LintLimitExceeded> => {
  if (Option.isNone(atMost) || count <= atMost.value) {
    return Result.void;
  }

  const command = lintCommandLine({
    shouldFix: false,
    since,
  });

  return Result.fail(
    LintLimitExceeded.make({
      limit: atMost.value,
      message: `This lint would check ${inWords}. That is more than the ${atMost.value} of --at-most, so it checked none: a stop does not lint that many. Lint them by hand in ${root}: \`${command}\`.`,
      units: count,
    }),
  );
};
