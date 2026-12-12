/**
 * A text file git tracks or does not ignore: its path relative to the repository root and its text.
 */
export interface TrackedFile {
  readonly path: string;
  readonly text: string;
}
