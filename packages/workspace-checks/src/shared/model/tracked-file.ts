/**
 * A text file git tracks: its path relative to the repository root and its text.
 */
export interface TrackedFile {
  readonly path: string;
  readonly text: string;
}
