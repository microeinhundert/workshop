import type { Path } from 'effect';

import type { Resolution } from '#src/shared/model/resolution.ts';

/**
 * Where the reference commands read and write in the stage's folder: the vendored page and the hook appended to it,
 * the frames, their manifest and the benchmark reports.
 */
export interface ReferenceLayout {
  readonly frames: string;
  readonly hook: string;
  readonly manifest: string;
  readonly output: string;
  readonly page: string;
}

/**
 * The reference layout of the stage project at a root.
 */
export const referenceLayout = (path: Path.Path, root: string): ReferenceLayout => {
  const output = path.join(root, 'Saved/Reference');

  return {
    frames: path.join(output, 'frames'),
    hook: path.join(root, 'reference/hook.js'),
    manifest: path.join(output, 'manifest.json'),
    output,
    page: path.join(root, 'reference/Perihelion.html'),
  };
};

/**
 * The report of a benchmark at a resolution, one per resolution so the two compared sizes keep their own.
 */
export const benchReportFile = (path: Path.Path, layout: ReferenceLayout, { height, width }: Resolution) => {
  return path.join(layout.output, `bench-${width}x${height}.json`);
};
