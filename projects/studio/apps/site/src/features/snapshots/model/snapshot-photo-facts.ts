import type { SnapshotDetail } from '@microeinhundert/studio-image-search/shared/model/snapshot-detail.ts';
import type { Snapshot } from '@microeinhundert/studio-image-search/shared/model/snapshot.ts';
import { Function, Option } from 'effect';

import { cameraLabel, captureDateLabel, fileSizeLabel, formatLabel } from '#src/features/snapshots/model/snapshot-detail-facts.ts';
import { licenceLabel, resolutionLabel } from '#src/features/snapshots/model/snapshot-facts.ts';
import { sourceBadgeOf } from '#src/features/snapshots/model/snapshot-source-badge.ts';

/**
 * What the lightbox names of a snapshot in its panel's head: its source, licence and title, which the gallery's record
 * and the loaded detail both state.
 */
export type PhotoSubject = Pick<Snapshot, 'alsoFrom' | 'id' | 'licence' | 'original' | 'provider' | 'sourceUrl' | 'title'>;

/**
 * One fact of the photograph as a tile: its name and how it reads.
 */
export interface PhotoFact {
  readonly term: string;
  readonly value: string;
}

/**
 * The line under the title of the panel: where the snapshot comes from, on what licence and how large it is.
 */
export const photoSubtitle = (subject: PhotoSubject) => {
  return `${sourceBadgeOf(subject).label} · ${licenceLabel(subject.licence)} · ${resolutionLabel(subject.original)}`;
};

/**
 * The facts of the original file: its size in pixels and on disk, and its format.
 */
const fileFactsOf = (detail: SnapshotDetail): readonly PhotoFact[] => {
  return [
    {
      term: 'Dimensions',
      value: `${detail.original.width} × ${detail.original.height} px`,
    },
    {
      term: 'Format',
      value: formatLabel(detail.original.mediaType),
    },
    {
      term: 'File size',
      value: fileSizeLabel(detail),
    },
  ];
};

/**
 * The facts of the photograph a person reads at a glance, beyond its source (which the tiles lead with, under its
 * glyph), in the order they are shown: its licence, the facts of its original file, when it was taken, with what and by
 * whom.
 */
export const photoFactsOf = (detail: SnapshotDetail): readonly PhotoFact[] => {
  return [
    {
      term: 'Licence',
      value: licenceLabel(detail.licence),
    },
    ...fileFactsOf(detail),
    {
      term: 'Capture date',
      value: captureDateLabel(detail.captureDate),
    },
    {
      term: 'Camera',
      value: cameraLabel(detail.camera),
    },
    {
      term: 'Creator',
      value: Option.getOrElse(Option.fromUndefinedOr(detail.creator), Function.constant('unknown')),
    },
  ];
};
