import type { Html } from '@effect/ui/html';
import type { SnapshotId } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { Function, Option } from 'effect';

import styles from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox.module.css';

/**
 * Options of {@link SnapshotLightboxId}.
 */
export interface SnapshotLightboxIdOptions {
  /**
   * The ID.
   */
  readonly props: Option.Option<SnapshotId>;
}

/**
 * The snapshot's ID as selectable text in a well, with the hint to paste it in ChatGPT as the scene; nothing while the
 * lightbox names no snapshot. The button that copies it stands in the actions beside the download.
 */
export const SnapshotLightboxId = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxIdOptions) => {
  return Option.match(options.props, {
    onNone: Function.constant([]),
    onSome: (id) => {
      return [h.div.key('id').class(styles.idBlock).children(h.code.class(styles.idText).children(id), h.p.class(styles.hint).children('Paste this ID in ChatGPT to use it as the scene.'))];
    },
  });
};
