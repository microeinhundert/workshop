import { Result } from 'effect';
import { requireIdentifier } from './guards.ts';
export const identifier = requireIdentifier;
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
      return new GenerationRef(
        yield* requireIdentifier(draftId),
        yield* requireIdentifier(requestId),
      );
    });
  }
  toJSON() {
    return { draft_id: this.draftId, request_id: this.requestId };
  }
}
