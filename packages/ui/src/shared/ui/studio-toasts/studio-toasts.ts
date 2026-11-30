import { type Component, UiSchema, type View } from '@effect/ui';
import { ToastData, type ToastItem, ToastProvider } from '@effect/ui-kit';
import type { Html } from '@effect/ui/html';
import { AlertIcon } from '@studio/icons/shared/ui/alert.ts';
import { CheckIcon } from '@studio/icons/shared/ui/check.ts';
import { CloseIcon } from '@studio/icons/shared/ui/close.ts';
import { Array, Duration, Function, Match, pipe, Schema } from 'effect';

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
 * What a toast tells: that something failed (`failure`), that work is under way (`progress`), or that something the
 * person did worked (`success`).
 */
export const ToastToneSchema = Schema.Literals(['failure', 'progress', 'success']);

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
 * The request that shows `toast`, or replaces the toast that shows with its id, keeping it until it is closed; a toast
 * of tone `success` closes itself after four seconds.
 */
const show = (toast: ToastMessage): ToastRequest => {
  return ToastRequestSchema.RequestedAdd({
    toast: {
      id: toast.id,
      title: toast.message,
      type: toast.tone,
      ...Match.value(toast.tone).pipe(
        Match.when('success', () => {
          return {
            timeout: SUCCESS_TIMEOUT,
          };
        }),
        Match.orElse(Function.constant({})),
      ),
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
 * Options of {@link StudioToastsMark}: its `props`.
 */
interface StudioToastsMarkOptions {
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
 * Options of {@link StudioToastsItem}: the provider's `parts` and its `props`.
 */
interface StudioToastsItemOptions<Msg> {
  readonly parts: ToastProviderParts<Msg>;
  readonly props: StudioToastsItemProps;
}

/**
 * One toast: its mark, its message, and the button that dismisses it.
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
      h.span.class(styles.mark).children(
        StudioToastsMark(h, {
          props: {
            tone: toast.type,
          },
        }),
      ),
      toastProvider
        .title({
          element: h.p.class(styles.message),
          toast,
        })
        .children(toast.title ?? ''),
      toastProvider
        .close({
          element: h.button.attr('aria-label', 'Dismiss').class(styles.dismiss),
          toast,
        })
        .children(CloseIcon(h)),
    );
};

/**
 * Options of {@link StudioToasts}: its `view`.
 */
export interface StudioToastsOptions<Msg, Requirements> {
  readonly view: (stack: View.Content<Msg>) => View.Content<Msg, Requirements>;
}

/**
 * The page's toasts, stacked at the top of the screen under the status bar, newest first, and kept until they are
 * dismissed: a region named "Notifications" that a keyboard reaches with F6, which announces each toast once, politely,
 * as it arrives. It owns the toasts any update below it adds with `$.send(ToastProvider, Toasts.show(…))`; `view`
 * draws the page with the stack where it belongs. The stack is an ordinary fixed element on the toast layer, not a
 * popover in the top layer.
 */
export const StudioToasts = <Msg, Requirements>(h: Html.H<Msg>, options: StudioToastsOptions<Msg, Requirements>) => {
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
