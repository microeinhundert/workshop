/**
 * A text file git tracks, or neither tracks nor ignores: its path relative to the repository root and its text.
 */
export interface TextFile {
  readonly path: string;
  readonly text: string;
}

// oxlint-disable house/no-rename-alias -- the deprecated name stays so the rename is not breaking.
/**
 * @deprecated Use TextFile.
 */
export type TrackedFile = TextFile;
// oxlint-enable house/no-rename-alias
