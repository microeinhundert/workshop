import type { Html } from '@effect/ui/html';
import { SheetHead } from '@microeinhundert/studio-ui/shared/ui/sheet-head/sheet-head.ts';

import { type PhotoSubject, photoSubtitle } from '#src/features/snapshots/model/snapshot-photo-facts.ts';

/**
 * Options of {@link SnapshotLightboxHead}.
 */
export interface SnapshotLightboxHeadOptions {
  /**
   * The snapshot it names.
   */
  readonly props: PhotoSubject;
}

/**
 * The head of the details: the snapshot's title over where it comes from, on what licence and how large its original
 * is.
 */
export const SnapshotLightboxHead = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxHeadOptions) => {
  return SheetHead(h, {
    props: options.props.title,
    view: [photoSubtitle(options.props)],
  }).key('head');
};
