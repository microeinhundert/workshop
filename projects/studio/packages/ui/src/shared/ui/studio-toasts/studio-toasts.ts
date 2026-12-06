import { type Component, UiSchema, type View } from '@effect/ui';
import { ToastData, type ToastItem, ToastProvider } from '@effect/ui-kit';
import type { Html } from '@effect/ui/html';
import { LookupTable } from '@microeinhundert/effect-kit';
import { AlertIcon } from '@microeinhundert/studio-icons/shared/ui/alert.ts';
import { CheckIcon } from '@microeinhundert/studio-icons/shared/ui/check.ts';
import { CloseIcon } from '@microeinhundert/studio-icons/shared/ui/close.ts';
import { Array, Duration, Function, Match, Option, pipe, Schema } from 'effect';

import { Spinner } from '#src/shared/ui/spinner/spinner.ts';

import styles from '#src/shared/ui/studio-toasts/studio-toasts.module.css';

/**
 * The most toasts the stack shows at once; older ones wait behind them.
 */
const VISIBLE_TOASTS = 3;

/**
 * How long a toast that tells a success stays, in milliseconds: it confirms something the person did and needs no
 * dismissing, while a failure or work under way stays until it is closed.
 */
const SUCCESS_TIMEOUT = Duration.toMillis(Duration.seconds(4));

/**
 * What a toast tells: that something failed (`failure`), that work is under way (`progress`), that something the
 * person did worked (`success`), or that something was done which a button in the toast takes back (`undo`).
 */
export const ToastToneSchema = Schema.Literals(['failure', 'progress', 'success', 'undo']);

/**
 * What a toast tells, as {@link ToastToneSchema} reads it.
 */
export type ToastTone = typeof ToastToneSchema.Type;

/**
 * The id of a toast, which a page picks, so it can replace or close the toast later.
 */
export const ToastIdSchema = Schema.NonEmptyString.pipe(Schema.brand('ToastId'));

/**
 * The id of a toast, as {@link ToastIdSchema} reads it.
 */
export type ToastId = typeof ToastIdSchema.Type;

/**
 * A toast as a page posts it: the id it later closes it by, its message and its tone.
 */
export interface ToastMessage {
  readonly id: ToastId;
  readonly message: string;
  readonly tone: ToastTone;
}

/**
 * The requests a page sends the toasts' provider with `$.send(ToastProvider, …)`, those of its own that the Studio
 * uses: showing a toast and closing one.
 */
const ToastRequestSchema = UiSchema.TaggedEnum({
  RequestedAdd: {
    toast: ToastData,
  },
  RequestedClose: {
    id: ToastIdSchema,
  },
});

/**
 * A request a page sends the toasts' provider.
 */
export type ToastRequest = Component.Shared.Receives<typeof ToastProvider>;

/**
 * How long a toast that offers to undo stays: eight seconds, long enough to read it and reach for its button.
 */
const UNDO_TIMEOUT = Duration.toMillis(Duration.seconds(8));

/**
 * The timeout a toast has of its own, if any.
 */
interface ToastTimeout {
  readonly timeout?: number;
}

/**
 * The timeout a toast of the tone has of its own: a success and an undo toast leave by themselves, the others stay
 * until closed.
 */
const TIMEOUTS = LookupTable.make<ToastTone, ToastTimeout>({
  failure: {},
  progress: {},
  success: {
    timeout: SUCCESS_TIMEOUT,
  },
  undo: {
    timeout: UNDO_TIMEOUT,
  },
});

/**
 * The request that shows `toast`, or replaces the toast that shows with its id, keeping it until it is closed or, for a
 * success or an undo toast, until its timeout.
 */
const show = (toast: ToastMessage): ToastRequest => {
  return ToastRequestSchema.RequestedAdd({
    toast: {
      id: toast.id,
      title: toast.message,
      type: toast.tone,
      ...TIMEOUTS.get(toast.tone),
    },
  });
};

/**
 * The request that closes the toast `id`, if it shows.
 */
const close = (id: ToastId): ToastRequest => {
  return ToastRequestSchema.RequestedClose({
    id,
  });
};

/**
 * Props of {@link StudioToastsMark}: the tone of its toast, as the kit carries it.
 */
interface StudioToastsMarkProps {
  readonly tone: string | undefined;
}

/**
 * Options of {@link StudioToastsMark}.
 */
interface StudioToastsMarkOptions {
  /**
   * The props of the mark.
   */
  readonly props: StudioToastsMarkProps;
}

/**
 * The mark at the start of a toast: a tick for a success, a turning ring for work under way, a warning for a failure.
 */
const StudioToastsMark = <Msg>(h: Html.H<Msg>, options: StudioToastsMarkOptions) => {
  return Match.value(options.props.tone).pipe(
    Match.when('progress', () => {
      return Spinner(h);
    }),
    Match.when('success', () => {
      return CheckIcon(h);
    }),
    Match.orElse(() => {
      return AlertIcon(h);
    }),
  );
};

/**
 * The parts of the toasts' provider, as its view hands them over.
 */
type ToastProviderParts<Msg> = Parameters<Parameters<typeof ToastProvider<Msg>>[1]['view']>[0];

/**
 * Props of {@link StudioToastsItem}: the toast it shows.
 */
interface StudioToastsItemProps {
  readonly toast: ToastItem;
}

/**
 * Options of {@link StudioToastsItem}.
 */
interface StudioToastsItemOptions<Msg> {
  /**
   * The message the Undo button of an undo toast sends given the toast's id, when the page hears undo.
   */
  readonly onUndo: Option.Option<(id: ToastId) => Msg>;
  /**
   * The parts of the toasts' provider.
   */
  readonly parts: ToastProviderParts<Msg>;
  /**
   * The props of the item.
   */
  readonly props: StudioToastsItemProps;
}

/**
 * Options of {@link StudioToastsUndoElement}.
 */
interface StudioToastsUndoElementOptions<Msg> {
  /**
   * The message its Undo button sends given the toast's id.
   */
  readonly onUndo: (id: ToastId) => Msg;
  /**
   * The props of the toast.
   */
  readonly props: StudioToastsItemProps;
}

/**
 * The element of an Undo button: it sends the message of `onUndo` until its toast starts to leave, after which a
 * press of the button that is still on screen sends nothing, so an undo is never delivered twice.
 */
const StudioToastsUndoElement = <Msg>(h: Html.H<Msg>, options: StudioToastsUndoElementOptions<Msg>) => {
  const { toast } = options.props;
  const button = h.button.class(styles.action);

  return Match.value(toast.transitionStatus).pipe(
    Match.when('ending', Function.constant(button)),
    Match.orElse(() => {
      return button.on('click', options.onUndo(ToastIdSchema.make(toast.id)));
    }),
  );
};

/**
 * The button of an undo toast that takes back what the toast tells, none for another toast or when its page hears no
 * undo. It is a `close` part of the provider, so one press closes the toast and the handler it adds sends the message
 * of `onUndo`.
 */
const StudioToastsUndo = <Msg>(h: Html.H<Msg>, options: StudioToastsItemOptions<Msg>) => {
  const { toast } = options.props;

  if (toast.type !== 'undo') {
    return [];
  }

  return Option.match(options.onUndo, {
    onNone: Function.constant([]),
    onSome: (onUndo) => {
      return [
        options.parts
          .close({
            element: StudioToastsUndoElement(h, {
              onUndo,
              props: options.props,
            }),
            toast,
          })
          .children('Undo'),
      ];
    },
  });
};

/**
 * The start of a toast: its mark and its message.
 */
const StudioToastsBody = <Msg>(h: Html.H<Msg>, options: StudioToastsItemOptions<Msg>) => {
  const { toast } = options.props;

  return [
    h.span.class(styles.mark).children(
      StudioToastsMark(h, {
        props: {
          tone: toast.type,
        },
      }),
    ),
    options.parts
      .title({
        element: h.p.class(styles.message),
        toast,
      })
      .children(toast.title ?? ''),
  ];
};

/**
 * One toast: its mark, its message, the button that takes it back when it is an undo toast, and the button that
 * dismisses it.
 */
const StudioToastsItem = <Msg>(h: Html.H<Msg>, options: StudioToastsItemOptions<Msg>) => {
  const { parts: toastProvider } = options;
  const { toast } = options.props;

  return toastProvider
    .root({
      element: h.div.class(styles.toast),
      toast,
    })
    .children(
      ...StudioToastsBody(h, options),
      ...StudioToastsUndo(h, options),
      toastProvider
        .close({
          element: h.button.attr('aria-label', 'Dismiss').class(styles.dismiss),
          toast,
        })
        .children(CloseIcon(h)),
    );
};

/**
 * Options of {@link StudioToasts}.
 */
export interface StudioToastsOptions<Msg, Requirements> {
  readonly onUndo?: (id: ToastId) => Msg;
  /**
   * Draws the page with the stack of toasts where it belongs.
   */
  readonly view: (stack: View.Content<Msg>) => View.Content<Msg, Requirements>;
}

/**
 * The page's toasts, stacked at the top of the screen under the status bar, newest first, and kept until they are
 * dismissed: a region named "Notifications" that a keyboard reaches with F6, which announces each toast once, politely,
 * as it arrives; an undo toast carries an Undo button that closes the toast and sends the message of `onUndo` with its
 * id. It owns the toasts any update below it adds with `$.send(ToastProvider, Toasts.show(…))`; `view` draws the page
 * with the stack where it belongs. The stack is an ordinary fixed element on the toast layer, not a popover in the top
 * layer.
 */
export const StudioToasts = <Msg, Requirements>(h: Html.H<Msg>, options: StudioToastsOptions<Msg, Requirements>) => {
  const onUndo = Option.fromUndefinedOr(options.onUndo);

  return ToastProvider(h, {
    props: {
      limit: VISIBLE_TOASTS,
      timeout: 0,
      topLayer: false,
    },
    view: (toastProvider) => {
      return options.view(
        toastProvider.viewport(h.div.class(styles.stack)).children(
          ...pipe(
            toastProvider.toasts,
            Array.map((toast) => {
              return StudioToastsItem(h, {
                onUndo,
                parts: toastProvider,
                props: {
                  toast,
                },
              });
            }),
          ),
        ),
      );
    },
  });
};

/**
 * The requests a page sends the toasts' provider: {@link show} and {@link close}.
 */
export const Toasts = {
  close,
  show,
};
