import { Data } from 'effect';

/** First-party tagged errors with one common message/cause constructor. */
export const taggedError = <Tag extends string>(tag: Tag) => {
  return class extends Data.TaggedError(tag)<{
    readonly cause?: unknown;
    readonly message: string;
  }> {
    declare readonly code?: string;
    declare readonly httpStatus?: number;
    declare readonly retryable?: boolean;
    declare readonly stage?: string;
    declare readonly urlHost?: null | string;
    declare readonly urlRejection?: string;

    constructor(message: string, options: { cause?: unknown } = {}) {
      super({ message, ...options });
    }
  };
};
