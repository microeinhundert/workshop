import { Match, Option, Predicate, Result, Struct } from 'effect';

import type { Correction, EditPurpose } from '#src/features/drafts/model/correction.ts';
import type { GenerationInput } from '#src/features/drafts/model/generation-input.ts';
import type { Generation } from '#src/features/generations/model/generation.ts';
import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * Shown when an edit of a Walk through and verify version does not say who asked for it.
 */
const STATE_PURPOSE = 'State the edit purpose: correction for a Walk through and verify correction, user_edit for a change the user asked for';

/**
 * Shown when an automatic correction targets a version whose mode authorizes none.
 */
const CORRECTION_UNAUTHORIZED = 'Automatic corrections need Walk through and verify; use user_edit for a change the user asked for';

/**
 * Whether the version was generated in Walk through and verify, whose selection authorizes paid corrections.
 */
const isVerified = (source: GenerationInput) => {
  return source.answers.generationMode?.id === 'walk_through_and_verify';
};

/**
 * The requested output a generation belongs to: its group for a group member, the generation itself otherwise.
 */
const requestedOutput = (generation: Generation) => {
  if (Predicate.isUndefined(generation.groupId)) {
    return generation.ref;
  }

  return GenerationRefSchema.make({
    draftId: generation.draftId,
    requestId: generation.groupId,
  });
};

/**
 * The budget of an automatic correction: the requested output the version corrects, kept across chained corrections
 * so they and their siblings share one budget. Only Walk through and verify authorizes corrections.
 */
const requireCorrection = (generation: Generation, source: GenerationInput): Result.Result<Option.Option<Correction>, ValidationError> => {
  if (!isVerified(source)) {
    return Result.fail(
      ValidationError.make({
        message: CORRECTION_UNAUTHORIZED,
      }),
    );
  }

  const root = Option.match(source.correction, {
    onNone: () => {
      return requestedOutput(generation);
    },
    onSome: Struct.get('root'),
  });

  return Result.succeed(
    Option.some({
      root,
    }),
  );
};

/**
 * An edit that does not say who asked for it, which only a version outside Walk through and verify allows.
 */
const requireUnstatedPurpose = (source: GenerationInput): Result.Result<Option.Option<Correction>, ValidationError> => {
  if (isVerified(source)) {
    return Result.fail(
      ValidationError.make({
        message: STATE_PURPOSE,
      }),
    );
  }

  return Result.succeed(Option.none());
};

/**
 * The budget an edit of a completed version spends: an automatic correction spends the budget of the output it
 * corrects, and a change the user asked for spends none and starts a new requested output. A Walk through and verify
 * version must say which one the edit is.
 */
export const branchCorrection = (generation: Generation, source: GenerationInput, purpose: EditPurpose | undefined) => {
  return Match.value(purpose).pipe(
    Match.when('correction', () => {
      return requireCorrection(generation, source);
    }),
    Match.when('user_edit', () => {
      return Result.succeed(Option.none<Correction>());
    }),
    Match.when(Match.undefined, () => {
      return requireUnstatedPurpose(source);
    }),
    Match.exhaustive,
  );
};
