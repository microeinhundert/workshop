import { Predicate, Result } from 'effect';

import { ValidationError } from '@/shared/model/domain-errors';

/**
 * Short URL-safe identifier: 1 to 80 letters, digits, underscores or hyphens.
 * Identifiers become R2 key segments and URL path parameters, so nothing else is allowed.
 */
const IDENTIFIER_PATTERN = /^[a-zA-Z0-9_-]{1,80}$/u;

/**
 * Accepts a short URL-safe identifier.
 */
export const requireIdentifier = (value: unknown): Result.Result<string, ValidationError> => {
  if (!Predicate.isString(value) || !IDENTIFIER_PATTERN.test(value)) {
    return Result.fail(new ValidationError('Invalid identifier'));
  }

  return Result.succeed(value);
};

/**
 * Identifies one generation request within a draft.
 * Construction is pure; all unknown input enters through make's Result.
 */
export class GenerationRef {
  readonly draftId: string;
  readonly requestId: string;

  /**
   * Creates a frozen reference from already validated identifiers; use {@link GenerationRef.make} for unknown input.
   */
  constructor(draftId: string, requestId: string) {
    this.draftId = draftId;
    this.requestId = requestId;
    Object.freeze(this);
  }

  /**
   * Validates both identifiers and creates the reference, failing with a ValidationError on invalid input.
   */
  static make(draftId: unknown, requestId: unknown) {
    return Result.gen(function* () {
      return new GenerationRef(yield* requireIdentifier(draftId), yield* requireIdentifier(requestId));
    });
  }

  /**
   * Serializes the reference in the snake_case wire format of the API and stored records.
   */
  toJSON() {
    return { draft_id: this.draftId, request_id: this.requestId };
  }
}
