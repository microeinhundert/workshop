import type { Path } from 'effect';

/**
 * Where the comparison reads and writes in the stage's folder: the reference frames, the Unreal captures, the frames
 * set side by side and their manifest.
 */
export interface ComparisonLayout {
  readonly frames: string;
  readonly manifest: string;
  readonly reference: string;
  readonly unreal: string;
}

/**
 * The comparison layout of the stage project at a root.
 */
export const comparisonLayout = (path: Path.Path, root: string): ComparisonLayout => {
  return {
    frames: path.join(root, 'Saved/Comparison/frames'),
    manifest: path.join(root, 'Saved/Comparison/manifest.json'),
    reference: path.join(root, 'Saved/Reference/frames'),
    unreal: path.join(root, 'Saved/Agent'),
  };
};
