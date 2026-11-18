import { Predicate, Result } from 'effect';

import { ValidationError } from '@/shared/model/domain-errors';

const IDENTIFIER_PATTERN = /^[a-zA-Z0-9_-]{1,80}$/u;

/** Accepts a short URL-safe identifier. */
export const requireIdentifier = (value: unknown): Result.Result<string, ValidationError> => {
  if (!Predicate.isString(value) || !IDENTIFIER_PATTERN.test(value)) {
    return Result.fail(new ValidationError('Invalid identifier'));
  }
  return Result.succeed(value);
};

/** Construction is pure; all unknown input enters through make's Result. */
export class GenerationRef {
  readonly draftId: string;
  readonly requestId: string;

  constructor(draftId: string, requestId: string) {
    this.draftId = draftId;
    this.requestId = requestId;
    Object.freeze(this);
  }

  static make(draftId: unknown, requestId: unknown) {
    return Result.gen(function* () {
      return new GenerationRef(yield* requireIdentifier(draftId), yield* requireIdentifier(requestId));
    });
  }

  toJSON() {
    return { draft_id: this.draftId, request_id: this.requestId };
  }
}
