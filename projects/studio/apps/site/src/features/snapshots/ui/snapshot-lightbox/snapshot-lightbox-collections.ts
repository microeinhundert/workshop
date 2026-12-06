import type { Html } from '@effect/ui/html';
import { CheckIcon } from '@microeinhundert/studio-icons/shared/ui/check.ts';
import { PlusIcon } from '@microeinhundert/studio-icons/shared/ui/plus.ts';
import { Chip } from '@microeinhundert/studio-ui/shared/ui/chip/chip.ts';
import { SectionTitle } from '@microeinhundert/studio-ui/shared/ui/section-title/section-title.ts';
import { Array } from 'effect';

import type { CollectionMark } from '#src/features/snapshots/model/snapshot-collection-marks.ts';
import type { SnapshotCollectionId } from '#src/shared/model/identifiers.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';

import styles from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox.module.css';

/**
 * Options of {@link SnapshotLightboxCollections}.
 */
export interface SnapshotLightboxCollectionsOptions<Msg> {
  /**
   * The message a press on a collection sends.
   */
  readonly onToggle: (collectionId: SnapshotCollectionId) => Msg;
  /**
   * The collections marked with whether the snapshot is in them, and whether the gallery holds the snapshot's record,
   * which adding it needs.
   */
  readonly props: {
    readonly canAdd: boolean;
    readonly collections: readonly CollectionMark[];
  };
}

/**
 * Options of {@link SnapshotLightboxCollectionsToggle}.
 */
interface SnapshotLightboxCollectionsToggleOptions<Msg> {
  /**
   * The message a press sends.
   */
  readonly onToggle: (collectionId: SnapshotCollectionId) => Msg;
  /**
   * The collection marked for the snapshot and whether the snapshot can be added.
   */
  readonly props: {
    readonly canAdd: boolean;
    readonly mark: CollectionMark;
  };
}

/**
 * One collection as a toggle chip, pressed while the snapshot is in it, with a tick before its name then and a plus
 * otherwise; one that does not hold the snapshot is off while the gallery holds no record of it to add.
 */
const SnapshotLightboxCollectionsToggle = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxCollectionsToggleOptions<Msg>) => {
  const { canAdd, mark } = options.props;

  return Chip(h, {
    element: h.button.attr('type', 'button'),
    leading: [mark.isMember ? CheckIcon(h) : PlusIcon(h)],
    props: {
      label: mark.name,
      size: 'control',
      tone: 'field',
    },
  })
    .key(mark.id)
    .attr('aria-pressed', String(mark.isMember))
    .disabled(!mark.isMember && !canAdd)
    .on('click', options.onToggle(mark.id));
};

/**
 * What the section says while the person has no collection: where to make one.
 */
const SnapshotLightboxCollectionsEmpty = <Msg>(h: Html.H<Msg>) => {
  return h.p.class(styles.hint).children('No collections yet.');
};

/**
 * The collections of the details panel: a titled section with a toggle chip for each, pressed while the snapshot is in
 * it, and the link to the page that makes and manages them beside its title.
 */
export const SnapshotLightboxCollections = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxCollectionsOptions<Msg>) => {
  const { collections } = options.props;

  return h.section.class(styles.section).children(
    h.div.class(styles.sectionHead).children(SectionTitle(h).children('Collections'), h.a.attr('href', StudioRoute.print(StudioRoute.SnapshotCollections())).class(styles.sectionLink).children('Make and manage collections')),
    Array.match(collections, {
      onEmpty: () => {
        return SnapshotLightboxCollectionsEmpty(h);
      },
      onNonEmpty: (marks) => {
        return h.div.class(styles.chips).children(
          ...Array.map(marks, (mark) => {
            return SnapshotLightboxCollectionsToggle(h, {
              onToggle: options.onToggle,
              props: {
                canAdd: options.props.canAdd,
                mark,
              },
            });
          }),
        );
      },
    }),
  );
};
