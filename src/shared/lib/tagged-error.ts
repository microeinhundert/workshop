import { Data } from 'effect';

/**
 * Base class factory for first-party tagged errors with one common `(message, { cause })` constructor.
 * Errors that carry extra diagnostics declare those fields on their own class.
 */
export const taggedError = <Tag extends string>(tag: Tag) => {
  return class extends Data.TaggedError(tag)<{
    readonly cause?: unknown;
    readonly message: string;
  }> {
    /**
     * Creates the error with a human-readable message and, optionally, the underlying cause.
     */
    constructor(message: string, options: { cause?: unknown } = {}) {
      super({ message, ...options });
    }
  };
};
