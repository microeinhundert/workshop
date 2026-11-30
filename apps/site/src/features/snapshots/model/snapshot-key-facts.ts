import type { SnapshotDetail } from '@studio/image-search/shared/model/snapshot-detail.ts';

import { formatLabel, orientationLabel } from '#src/features/snapshots/model/snapshot-detail-facts.ts';
import { resolutionLabel } from '#src/features/snapshots/model/snapshot-facts.ts';

/**
 * Which fact of the file a key fact states, which picks its glyph.
 */
export type KeyFactKind = 'dimensions' | 'format' | 'orientation';

/**
 * One fact of the file a person reads at a glance: what kind it is and how it reads.
 */
export interface KeyFact {
  readonly kind: KeyFactKind;
  readonly label: string;
}

/**
 * The facts of the original file a person weighs first, in the order they are shown: its size in pixels, which way its
 * long side runs and its format.
 */
export const keyFactsOf = (detail: SnapshotDetail): readonly KeyFact[] => {
  return [
    {
      kind: 'dimensions',
      label: resolutionLabel(detail.original),
    },
    {
      kind: 'orientation',
      label: orientationLabel(detail.original),
    },
    {
      kind: 'format',
      label: formatLabel(detail.original.mediaType),
    },
  ];
};
