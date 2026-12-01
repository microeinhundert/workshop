import type { Html } from '@effect/ui/html';
import type { Originated } from '@studio/image-search/shared/model/snapshot-origins.ts';
import { Chip, type ChipTone } from '@studio/ui/shared/ui/chip/chip.ts';

import { sourceBadgeOf } from '#src/features/snapshots/model/snapshot-source-badge.ts';
import { SNAPSHOT_SOURCE_ICONS } from '#src/features/snapshots/ui/snapshot-source-badge/snapshot-source-icons.ts';

/**
 * Options of {@link SnapshotSourceBadge}: the snapshot whose source it names and the ground it sits on, as its `props`.
 */
export interface SnapshotSourceBadgeOptions {
  readonly props: {
    readonly snapshot: Originated;
    readonly tone: ChipTone;
  };
}

/**
 * The badge that names where a snapshot comes from: a small glyph of the provider that listed it first and its short
 * name, with a count of the other providers that list it. The tile shows it over the photograph and the lightbox over its
 * details; the caller chains the class that places it.
 */
export const SnapshotSourceBadge = <Msg>(h: Html.H<Msg>, options: SnapshotSourceBadgeOptions) => {
  const { snapshot, tone } = options.props;
  const badge = sourceBadgeOf(snapshot);

  return Chip(h, {
    element: h.span,
    leading: [SNAPSHOT_SOURCE_ICONS.get(badge.provider)(h)],
    props: {
      label: badge.label,
      size: 'compact',
      tone,
    },
  });
};
