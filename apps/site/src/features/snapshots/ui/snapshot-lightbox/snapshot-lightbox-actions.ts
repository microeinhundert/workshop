import type { View } from '@effect/ui';
import type { Html } from '@effect/ui/html';
import { Button } from '@studio/ui/shared/ui/button/button.ts';
import { SheetActions } from '@studio/ui/shared/ui/sheet-actions/sheet-actions.ts';
import { Array } from 'effect';

/**
 * Options of {@link SnapshotLightboxActions}: the message that asks to copy the snapshot's ID (`onCopy`) and the
 * download button, if the rights allow one, as its `view`.
 */
export interface SnapshotLightboxActionsOptions<Msg, Download extends View.Children<Msg>> {
  readonly onCopy: Msg;
  readonly view: Download;
}

/**
 * The actions of the details side by side: the download as the primary one, when it is on offer, and Copy ID, which the
 * C key presses too, as the secondary one.
 */
export const SnapshotLightboxActions = <Msg, const Download extends View.Children<Msg>>(h: Html.H<Msg>, options: SnapshotLightboxActionsOptions<Msg, Download>) => {
  return SheetActions(h, {
    view: Array.append(
      options.view,
      Button(h, {
        onPress: options.onCopy,
        props: {
          type: 'button',
          variant: 'secondary',
        },
      })
        .attr('aria-keyshortcuts', 'C')
        .children('Copy ID'),
    ),
  }).key('actions');
};
