import { Result } from 'effect';

import { ValidationError } from '@/shared/model/domain-errors';

export function requireIdentifier(value: unknown): Result.Result<string, ValidationError> {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(value) ? Result.succeed(value) : Result.fail(new ValidationError('Invalid identifier'));
}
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
