import { Data } from 'effect';

/**
 * Base class factory for first-party tagged errors with one common `(message, { cause })` constructor.
 * The optional diagnostic fields are declared here so code handling any Studio failure can read them uniformly.
 */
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

    /**
     * Creates the error with a human-readable message and, optionally, the underlying cause.
     */
    constructor(message: string, options: { cause?: unknown } = {}) {
      super({ message, ...options });
    }
  };
};
