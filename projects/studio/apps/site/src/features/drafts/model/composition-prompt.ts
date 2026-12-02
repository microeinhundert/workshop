import { Predicate, Result, String } from 'effect';

import type { ReferenceImages } from '#src/features/drafts/model/reference-images.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * Shortest prompt accepted; shorter text cannot describe a complete composition.
 */
const MIN_PROMPT_LENGTH = 30;

/**
 * Longest prompt accepted, which keeps the provider request within its limits.
 */
const MAX_PROMPT_LENGTH = 30_000;

/**
 * Matches `@name` mentions, which the provider does not understand; images are cited by
 * number instead.
 */
const MENTION_PATTERN = /@[A-Za-z_][\w-]*/u;

/**
 * Whether a prompt has a complete composition's length.
 */
const hasPromptLength = (value: string) => {
  return String.length(String.trim(value)) >= MIN_PROMPT_LENGTH && String.length(value) <= MAX_PROMPT_LENGTH;
};

/**
 * Validates a composition prompt and returns it, checking its length, rejecting
 * `@mentions` and ensuring it cites only the numbered images.
 */
export const requirePrompt = (value: string | undefined, images: ReferenceImages) => {
  return Result.gen(function* () {
    if (Predicate.isUndefined(value) || !hasPromptLength(value)) {
      return yield* Result.fail(
        ValidationError.make({
          message: 'Provide a complete composition prompt',
        }),
      );
    }

    if (MENTION_PATTERN.test(value)) {
      return yield* Result.fail(
        ValidationError.make({
          message: 'Use image 1 for the scene and image 2 for the person',
        }),
      );
    }

    yield* images.requireCitations(value);

    return value;
  });
};
