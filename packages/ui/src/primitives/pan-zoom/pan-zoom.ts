import { Component, Mount, type View } from '@effect/ui';
import type { Html } from '@effect/ui/html';

import { TrackZoomGestures } from '#src/primitives/pan-zoom/zoom-gestures.ts';

import styles from '#src/primitives/pan-zoom/pan-zoom.module.css';

/**
 * Props of {@link PanZoom}: what the frame is called for assistive technology, and whether it is the one on screen; a
 * frame taken off screen is drawn as it is again.
 */
export interface PanZoomProps {
  readonly isShown: boolean;
  readonly label: string;
}

/**
 * The keys that zoom a focused frame, announced on it.
 */
const ZOOM_KEYS = '+ - 0';

/**
 * Options of {@link PanZoom}: its `props` and its `view`.
 */
export interface PanZoomOptions<Msg, Requirements> {
  readonly props: PanZoomProps;
  readonly view: View.Content<Msg, Requirements>;
}

/**
 * A frame its content is zoomed and panned in, in place (the gestures of {@link TrackZoomGestures}): focusable, so the keys
 * zoom and pan it, and named by `label` as a group whose zoom keys it announces. It fills its container, which neither
 * zooms nor pans and bounds how far a zoomed frame moves. Returns the frame's builder, so a caller may add to it.
 */
export const PanZoom = <Msg, Requirements>(h: Html.H<Msg>, options: PanZoomOptions<Msg, Requirements>) => {
  return h.span
    .attrs({
      'aria-keyshortcuts': ZOOM_KEYS,
      'aria-label': options.props.label,
      role: 'group',
      tabindex: '0',
    })
    .class(styles.zoom)
    .onMount(
      TrackZoomGestures({
        isShown: options.props.isShown,
      }).pipe(
        Mount.map(() => {
          return Component.noop;
        }),
      ),
    )
    .children(options.view);
};
