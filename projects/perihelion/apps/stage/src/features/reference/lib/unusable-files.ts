import { ReferenceFilesUnusable } from '#src/features/reference/model/reference-failures.ts';

/**
 * The failure of a file of the reference that could not be read or written: `what` says what could not be done, and
 * the cause names the file and why.
 */
export const unusableFiles = (what: string) => {
  return ({ message }: { readonly message: string }) => {
    return ReferenceFilesUnusable.make({
      message: `${what}: ${message}`,
    });
  };
};
