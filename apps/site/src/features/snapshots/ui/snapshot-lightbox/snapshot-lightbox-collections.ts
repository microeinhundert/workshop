import type { Html } from '@effect/ui/html';
import { Array } from 'effect';

import type { CollectionMark } from '#src/features/snapshots/model/snapshot-collection-marks.ts';
import type { SnapshotCollectionId } from '#src/shared/model/identifiers.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';

import styles from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox.module.css';

/**
 * Options of {@link SnapshotLightboxCollections}: the message a press on a collection sends (`onToggle`), and the
 * collections marked with whether the snapshot is in them, and whether the gallery holds the snapshot's record, which
 * adding it needs, as its `props`.
 */
export interface SnapshotLightboxCollectionsOptions<Msg> {
  readonly onToggle: (collectionId: SnapshotCollectionId) => Msg;
  readonly props: {
    readonly canAdd: boolean;
    readonly collections: readonly CollectionMark[];
  };
}

/**
 * Options of {@link SnapshotLightboxCollectionsToggle}: the message a press sends (`onToggle`), the collection marked for
 * the snapshot and whether the snapshot can be added, as its `props`.
 */
interface SnapshotLightboxCollectionsToggleOptions<Msg> {
  readonly onToggle: (collectionId: SnapshotCollectionId) => Msg;
  readonly props: {
    readonly canAdd: boolean;
    readonly mark: CollectionMark;
  };
}

/**
 * One collection as a button, pressed while the snapshot is in it; one that does not hold the snapshot is off while the
 * gallery holds no record of it to add.
 */
const SnapshotLightboxCollectionsToggle = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxCollectionsToggleOptions<Msg>) => {
  const { canAdd, mark } = options.props;

  return h.button
    .key(mark.id)
    .attrs({
      'aria-pressed': String(mark.isMember),
      type: 'button',
    })
    .disabled(!mark.isMember && !canAdd)
    .class(styles.action)
    .on('click', options.onToggle(mark.id))
    .children(mark.name);
};

/**
 * The collections of the details panel: a button for each, pressed while the snapshot is in it, and a link to the page
 * that makes and manages them.
 */
export const SnapshotLightboxCollections = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxCollectionsOptions<Msg>) => {
  const { collections } = options.props;

  return h.section.class(styles.section).children(
    h.h3.class(styles.sectionTitle).children('Collections'),
    h.div.class(styles.actions).children(
      ...Array.map(collections, (mark) => {
        return SnapshotLightboxCollectionsToggle(h, {
          onToggle: options.onToggle,
          props: {
            canAdd: options.props.canAdd,
            mark,
          },
        });
      }),
    ),
    h.a.attr('href', StudioRoute.print(StudioRoute.SnapshotCollections())).children('Make and manage collections'),
  );
};
