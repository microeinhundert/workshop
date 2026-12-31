/**
 * A rule of the format's `SPECIFICATION.md` that the reader refuses a file by, beside those of the Schemas.
 */
type ReadingRule = 'file-size' | 'nesting' | 'no-empty-object' | 'one-key-once' | 'strict-json' | 'version-first';

/**
 * Where a value stands in a file: the keys and the indices that lead to it.
 */
export type FilePath = readonly (number | string)[];

/**
 * Something a file is refused for, and where it stands in it.
 */
export interface Found {
  readonly message: string;
  readonly path: FilePath;
}

/**
 * What a rule refuses, with the name of the rule at the end of its message.
 */
export const foundBy = (rule: ReadingRule, { message, path }: Found): Found => {
  return {
    message: `${message} (${rule})`,
    path,
  };
};
