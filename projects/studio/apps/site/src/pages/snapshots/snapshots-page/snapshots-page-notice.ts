import type { Html } from '@effect/ui/html';
import { Function } from 'effect';

import { SNAPSHOT_ADDRESS, snapshotAddress } from '#src/features/snapshots/model/snapshot-address.ts';
import { PAGE_INSET, PageInset } from '#src/shared/ui/page-inset/page-inset.ts';

/**
 * Options of {@link SnapshotsPageNotice}.
 */
export interface SnapshotsPageNoticeOptions {
  /**
   * What the address's `?snapshot=` holds.
   */
  readonly props: string | undefined;
}

/**
 * What the page tells above its content when its address names a snapshot by text that is no snapshot ID: what it got
 * and what an ID looks like, as an alert; nothing otherwise.
 */
export const SnapshotsPageNotice = <Msg>(h: Html.H<Msg>, options: SnapshotsPageNoticeOptions) => {
  return SNAPSHOT_ADDRESS.$match(snapshotAddress(options.props), {
    Malformed: ({ text }) => {
      return [PageInset(h, PAGE_INSET.full).children(h.p.attr('role', 'alert').children(`“${text}” is not a snapshot ID. An ID reads commons:128734512 or openverse: and a UUID; copy one from a snapshot with Copy ID.`))];
    },
    Named: Function.constant([]),
    None: Function.constant([]),
  });
};
