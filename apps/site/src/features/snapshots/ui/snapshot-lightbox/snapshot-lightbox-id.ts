import type { Html } from '@effect/ui/html';
import type { SnapshotId } from '@studio/image-search/shared/model/snapshot-id.ts';
import { Chip } from '@studio/ui/shared/ui/chip/chip.ts';
import { Function, Option } from 'effect';

import styles from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox.module.css';

/**
 * Options of {@link SnapshotLightboxId}: the message that asks to copy the ID (`onCopy`), and the ID as its `props`.
 */
export interface SnapshotLightboxIdOptions<Msg> {
  readonly onCopy: Msg;
  readonly props: Option.Option<SnapshotId>;
}

/**
 * The snapshot's ID as selectable text in a well, with the chip that copies it and the hint to paste it in ChatGPT as the
 * scene; nothing while the lightbox names no snapshot.
 */
export const SnapshotLightboxId = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxIdOptions<Msg>) => {
  return Option.match(options.props, {
    onNone: Function.constant([]),
    onSome: (id) => {
      return [
        h.div
          .key('id')
          .class(styles.idBlock)
          .children(
            h.div.class(styles.snapshotId).children(
              h.code.class(styles.idText).children(id),
              Chip(h, {
                leading: [],
                props: {
                  label: 'Copy ID',
                  removable: false,
                },
              })
                .attr('aria-keyshortcuts', 'C')
                .on('click', options.onCopy),
            ),
            h.p.class(styles.hint).children('Paste this ID in ChatGPT to use it as the scene.'),
          ),
      ];
    },
  });
};
