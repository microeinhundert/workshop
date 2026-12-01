import type { Html } from '@effect/ui/html';
import { LookupTable } from '@studio/effect-kit';
import { AspectRatioIcon } from '@studio/icons/shared/ui/aspect-ratio.ts';
import { LicenceIcon } from '@studio/icons/shared/ui/licence.ts';
import { OrientationIcon } from '@studio/icons/shared/ui/orientation.ts';
import { PhotoFrameIcon } from '@studio/icons/shared/ui/photo-frame.ts';
import type { Snapshot } from '@studio/image-search/shared/model/snapshot.ts';
import { Badge } from '@studio/ui/shared/ui/badge/badge.ts';
import { Array, Function, Option } from 'effect';

import { licenceLabel } from '#src/features/snapshots/model/snapshot-facts.ts';
import type { KeyFact, KeyFactKind } from '#src/features/snapshots/model/snapshot-key-facts.ts';
import { SnapshotSourceBadge } from '#src/features/snapshots/ui/snapshot-source-badge/snapshot-source-badge.ts';

import styles from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox.module.css';

/**
 * What the header names of a snapshot: its source and licence, creator and title, which the gallery's record and the
 * loaded detail both state.
 */
export type SnapshotLightboxSubject = Pick<Snapshot, 'alsoFrom' | 'creator' | 'id' | 'licence' | 'provider' | 'sourceUrl' | 'title'>;

/**
 * Options of {@link SnapshotLightboxHeader}: the snapshot it names and the facts of its file, once the detail has loaded,
 * as its `props`.
 */
export interface SnapshotLightboxHeaderOptions {
  readonly props: {
    readonly facts: readonly KeyFact[];
    readonly subject: SnapshotLightboxSubject;
  };
}

/**
 * The glyph in front of each key fact.
 */
const KEY_FACT_ICONS = LookupTable.make<KeyFactKind, typeof AspectRatioIcon>({
  dimensions: AspectRatioIcon,
  format: PhotoFrameIcon,
  orientation: OrientationIcon,
});

/**
 * The badges under the title: where the snapshot comes from, its licence and the facts of its file, each a short fact
 * that is no control.
 */
const SnapshotLightboxHeaderBadges = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxHeaderOptions) => {
  const { facts, subject } = options.props;

  return h.div.class(styles.badges).children(
    SnapshotSourceBadge(h, {
      props: {
        snapshot: subject,
        tone: 'field',
      },
    }),
    Badge(h, {
      icon: LicenceIcon(h),
      props: {
        label: licenceLabel(subject.licence),
        tone: 'field',
      },
    }),
    ...Array.map(facts, (fact) => {
      return Badge(h, {
        icon: KEY_FACT_ICONS.get(fact.kind)(h),
        props: {
          label: fact.label,
          tone: 'field',
        },
      });
    }),
  );
};

/**
 * The creator the provider states, as a line under the title; nothing while it states none.
 */
const SnapshotLightboxHeaderCreator = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxHeaderOptions) => {
  return Option.match(Option.fromUndefinedOr(options.props.subject.creator), {
    onNone: Function.constant([]),
    onSome: (creator) => {
      return [h.p.class(styles.creator).children(`by ${creator}`)];
    },
  });
};

/**
 * The head of the details: the title first, then who made the photograph, and the badges that say where it comes from, on what
 * licence and what its file is.
 */
export const SnapshotLightboxHeader = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxHeaderOptions) => {
  return [
    h.div
      .key('header')
      .class(styles.header)
      .children(h.h2.class(styles.title).children(options.props.subject.title), ...SnapshotLightboxHeaderCreator(h, options), SnapshotLightboxHeaderBadges(h, options)),
  ];
};
