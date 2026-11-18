import { Data } from 'effect';
/** First-party tagged errors with one common message/cause constructor. */
export const taggedError = <Tag extends string>(tag: Tag) =>
  class extends Data.TaggedError(tag)<{
    readonly message: string;
    readonly cause?: unknown;
  }> {
    declare readonly code?: string;
    declare readonly httpStatus?: number;
    declare readonly stage?: string;
    declare readonly retryable?: boolean;
    declare readonly urlHost?: string | null;
    declare readonly urlRejection?: string;
    constructor(message: string, options: { cause?: unknown } = {}) {
      super({ message, ...options });
    }
  };
