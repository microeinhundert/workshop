import { type Component, View } from '@effect/ui';
import { Drawer, type DrawerProps } from '@effect/ui-kit';
import type { Html } from '@effect/ui/html';
import { CloseIcon } from '@microeinhundert/studio-icons/shared/ui/close.ts';
import { Function, Option } from 'effect';

import { IconButton } from '#src/shared/ui/icon-button/icon-button.ts';
import { ProgressiveBlur } from '#src/shared/ui/progressive-blur/progressive-blur.ts';

import styles from '#src/shared/ui/sheet/sheet.module.css';

/**
 * Props of {@link Sheet}: whether it is open, which the caller owns.
 */
export interface SheetProps {
  readonly open: boolean;
}

/**
 * What the view of a {@link Sheet} gets: the parts and plain values of Effect UI kit's `Drawer`, such as `trigger`,
 * `title` and `swiping`.
 */
export type SheetParts = Component.Headless.Parts<typeof Drawer>;

/**
 * How the Studio's sheet behaves, as the kit's `Drawer` takes it: drawn in place, not modal, closed neither by a press
 * outside nor by focus leaving it, leaving focus where it is as it opens, and swiped down to close.
 */
const IN_PLACE: Omit<DrawerProps, 'open'> = {
  disablePointerDismissal: true,
  initialFocus: false,
  modal: false,
  swipeDirection: 'down',
  topLayer: false,
};

/**
 * Props of {@link SheetClose}: the name of the button.
 */
interface SheetCloseProps {
  readonly label: string;
}

/**
 * Options of {@link SheetClose}.
 */
interface SheetCloseOptions {
  /**
   * The kit's parts of the sheet.
   */
  readonly parts: SheetParts;
  /**
   * The props of the close button.
   */
  readonly props: SheetCloseProps;
}

/**
 * The close button of a sheet, named `label`: a bare icon in its top right corner on wide screens.
 */
const SheetClose = <Msg>(h: Html.H<Msg>, options: SheetCloseOptions) => {
  const { label } = options.props;

  return options.parts
    .close(
      IconButton(h, {
        props: {
          label,
          quiet: true,
        },
      }),
    )
    .class(styles.close)
    .children(CloseIcon(h));
};

/**
 * Whether the sheet's content waits: for the frames in which the kit holds an opening sheet at its starting style, out
 * of sight, so the press that opens it builds and lays out only the sheet's frame, its handle and its close button, and
 * the content arrives in the commit that lets the sheet in.
 * The kit lets the sheet in after its first open frame has rendered, which only a browser host does: under `TestHost`
 * and in a server render the sheet stays `starting`, so an open sheet's content is never drawn there.
 */
const isContentDeferred = (drawer: SheetParts) => {
  return drawer.transitionStatus === 'starting';
};

/**
 * Props of {@link SheetPanel}: the label of its close button and its label.
 */
export interface SheetPanelProps {
  readonly closeLabel: string;
  readonly label: string;
}

/**
 * Options of {@link SheetPanel}.
 */
export interface SheetPanelOptions<Msg, Content extends View.Children<Msg>> {
  /**
   * The kit's parts of the sheet.
   */
  readonly parts: SheetParts;
  /**
   * The props of the panel.
   */
  readonly props: SheetPanelProps;
  /**
   * The content of the panel.
   */
  readonly view: Content;
}

/**
 * The glass sheet named `label` with `content` scrolling in it: docked at the right with a close button named
 * `closeLabel` on wide screens, and a drawer along the bottom with a grab handle over a progressive blur on a phone. It
 * slides in from its side and back out, without motion under reduced motion, and draws nothing while the sheet is
 * closed. The content waits while the opening sheet is held at its starting style (see {@link isContentDeferred}), and
 * stays through the close; in a browser the sheet never shows without it, while under `TestHost` and in a server
 * render, which never leave the starting style, it draws the frame alone.
 */
export const SheetPanel = <Msg, const Content extends View.Children<Msg>>(h: Html.H<Msg>, options: SheetPanelOptions<Msg, Content>) => {
  const { parts: drawer } = options;

  return Option.match(Option.fromUndefinedOr(drawer.portal(h.dialog.attr('aria-label', options.props.label))), {
    onNone: () => {
      return View.text('');
    },
    onSome: (portal) => {
      const body = h.div.class(styles.body);

      return portal.children(
        drawer.popup(h.div.class(styles.sheet)).children(
          ProgressiveBlur(h).class(styles.blur),
          h.span.attr('aria-hidden', 'true').class(styles.handle),
          SheetClose(h, {
            parts: drawer,
            props: {
              label: options.props.closeLabel,
            },
          }),
          isContentDeferred(drawer) ? body : body.children(options.view),
        ),
      );
    },
  });
};

/**
 * Options of {@link Sheet}: the key that tells it apart from the other drawers of its parent, if it has any (a scene
 * addresses it by that key); the messages it sends, which include the one Escape sends when the sheet answers it
 * differently from its other ways to close, its props and its view.
 */
export interface SheetOptions<Msg, Requirements> {
  readonly key?: string;
  readonly onClose: Msg;
  /**
   * The message Escape sends when the sheet answers it differently from its other ways to close.
   */
  readonly onEscape?: Msg;
  readonly onOpen?: Msg;
  readonly props: SheetProps;
  readonly view: (drawer: SheetParts) => View.Content<Msg, Requirements>;
}

/**
 * A sheet on Effect UI kit's `Drawer`. It is drawn in place and not modal, so the page stays usable and the toasts stay
 * above it, and a press outside or focus leaving it does not close it; opening it leaves focus on its trigger. Its
 * trigger, its close button and a swipe down send `onClose`, and so does Escape unless the sheet has an `onEscape`,
 * which Escape sends instead: the kit's swipe, from anywhere on the sheet, closes it past half its height or on a fast
 * flick. As the close starts, focus inside goes back to the trigger. The view draws the trigger and the sheet with
 * {@link SheetPanel}, from the parts, which names the sheet from its first frame and draws its content once the kit
 * lets the opening sheet in, which only a browser host does.
 */
export const Sheet = <Msg, Requirements>(h: Html.H<Msg>, options: SheetOptions<Msg, Requirements>) => {
  return Drawer(h, {
    key: options.key,
    onEmit: {
      RequestedClose: ({ reason }) => {
        return Option.fromUndefinedOr(options.onEscape).pipe(
          Option.filter(() => {
            return reason === 'escape-key';
          }),
          Option.getOrElse(() => {
            return options.onClose;
          }),
        );
      },
      RequestedOpen: () => {
        return options.onOpen;
      },
      Settled: Function.constUndefined,
      Snapped: Function.constUndefined,
    },
    props: {
      ...IN_PLACE,
      open: options.props.open,
    },
    view: options.view,
  });
};
