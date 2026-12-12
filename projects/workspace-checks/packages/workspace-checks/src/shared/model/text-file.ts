/**
 * A text file git tracks, or neither tracks nor ignores: its path relative to the repository root and its text.
 */
export interface TextFile {
  readonly path: string;
  readonly text: string;
}

/**
 * @deprecated Use TextFile.
 */
export type TrackedFile = TextFile;
