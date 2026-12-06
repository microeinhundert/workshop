import type { Html } from '@effect/ui/html';
import { InfoIcon } from '@microeinhundert/studio-icons/shared/ui/info.ts';
import { Array } from 'effect';

import type { SnapshotNoticeSchema } from '#src/features/snapshots/model/snapshot-search-notices.ts';

import styles from '#src/features/snapshots/ui/snapshot-notices-dialog/snapshot-notices-dialog.module.css';

/**
 * Options of {@link SnapshotNoticesDialogNotice}.
 */
interface SnapshotNoticesDialogNoticeOptions {
  /**
   * What the notice stands for.
   */
  readonly key: typeof SnapshotNoticeSchema.Type.key;
  /**
   * The notice's words.
   */
  readonly props: {
    readonly text: string;
  };
}

/**
 * One notice about the search as a compact row: an info icon beside a short text.
 */
const SnapshotNoticesDialogNotice = <Msg>(h: Html.H<Msg>, options: SnapshotNoticesDialogNoticeOptions) => {
  return h.li.key(options.key).class(styles.notice).children(InfoIcon(h), h.span.children(options.props.text));
};

/**
 * Options of {@link SnapshotNoticesDialogNotices}.
 */
export interface SnapshotNoticesDialogNoticesOptions {
  /**
   * The name of the group and its notices.
   */
  readonly props: {
    readonly label: string;
    readonly notices: readonly (typeof SnapshotNoticeSchema.Type)[];
  };
}

/**
 * A group of notices, a list named by its label, one row for each; nothing while the group has none.
 */
export const SnapshotNoticesDialogNotices = <Msg>(h: Html.H<Msg>, options: SnapshotNoticesDialogNoticesOptions) => {
  const { label, notices } = options.props;

  if (Array.isReadonlyArrayEmpty(notices)) {
    return [];
  }

  return [
    h.ul
      .attr('aria-label', label)
      .class(styles.notices)
      .children(
        ...Array.map(notices, ({ key, text }) => {
          return SnapshotNoticesDialogNotice(h, {
            key,
            props: {
              text,
            },
          });
        }),
      ),
  ];
};
