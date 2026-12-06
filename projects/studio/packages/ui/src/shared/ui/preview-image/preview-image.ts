import { Command, Component, Mount, View } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { LookupTable } from '@microeinhundert/effect-kit';
import { Duration, Effect, Function, Match, Number, Option, Schema } from 'effect';

import { FADE_IN, PreviewImageFallback } from '#src/shared/ui/preview-image/preview-image-fallback.ts';
import { PreviewImageMessage, PreviewImageModel, PreviewImageProps, type PreviewPriority } from '#src/shared/ui/preview-image/preview-image-messages.ts';
import { isLoadedImage, savedPreview } from '#src/shared/ui/preview-image/preview-image-state.ts';
import { retryDelay } from '#src/shared/ui/preview-image/retry-delay.ts';

/**
 * Waits `pause` milliseconds before a failed preview is tried again.
 */
export const WaitBeforeRetry = Command.make(
  'WaitBeforeRetry',
  {
    args: {
      pause: Schema.Finite,
    },
    mode: 'switch',
  },
  ({ pause }) => {
    return Effect.as(Effect.sleep(Duration.millis(pause)), PreviewImageMessage.CompletedWaitBeforeRetry());
  },
);

/**
 * Reports an image that holds its picture as it is mounted, as a server-rendered one does that the browser finished
 * before the page hydrated: no `load` event follows for it. An element takes one mount, so a retried image, which fades
 * in, never takes this one.
 */
export const SettleCompleteImage = Mount.make('SettleCompleteImage', {}, (node: HTMLImageElement) => {
  return Effect.sync(() => {
    if (!isLoadedImage(node)) {
      return Component.noop;
    }

    return PreviewImageMessage.LoadedImage();
  });
});

/**
 * The loading attributes of each priority: the main picture is fetched first, a visible one at once, a deferred one as
 * it comes near the screen.
 */
const LOADING = LookupTable.make<PreviewPriority, { readonly [Property in 'fetchpriority' | 'loading']: string }>({
  deferred: {
    fetchpriority: 'auto',
    loading: 'lazy',
  },
  main: {
    fetchpriority: 'high',
    loading: 'eager',
  },
  visible: {
    fetchpriority: 'auto',
    loading: 'eager',
  },
});

/**
 * What a preview draws while it pauses before a retry, or once a blank one is out of retries: an empty text.
 */
const NOTHING = View.text('');

/**
 * Props of {@link PreviewImagePicture}: the preview's props, whether its image has loaded and how many times it has
 * been tried again.
 */
interface PreviewImagePictureProps {
  readonly image: typeof PreviewImageProps.Type;
  readonly isLoaded: boolean;
  readonly retries: number;
}

/**
 * Options of {@link PreviewImagePicture}.
 */
interface PreviewImagePictureOptions {
  /**
   * The props of the picture.
   */
  readonly props: PreviewImagePictureProps;
}

/**
 * The image of a preview on its `retries`th try, a new element each time, so the browser fetches it again; one tried
 * again fades in, and a first one that holds its picture as it mounts is marked loaded, since the browser sent no event
 * for it. Once it has loaded it is marked `data-loaded`, which ends the loading sweep of the frame it lies in
 * (`IMAGE_SHEEN`).
 */
const PreviewImagePicture = (h: Html.H<typeof PreviewImageMessage.Type>, options: PreviewImagePictureOptions) => {
  const { image: props, isLoaded, retries } = options.props;

  const image = h.img
    .key(`${retries}`)
    .attrs({
      alt: props.alt,
      'data-loaded': isLoaded ? '' : undefined,
      decoding: 'async',
      draggable: 'false',
      sizes: props.sizes,
      src: props.src,
      srcset: props.srcset,
      ...LOADING.get(props.priority ?? 'deferred'),
    })
    .class(props.class);

  if (retries === 0) {
    return image.onMount(SettleCompleteImage());
  }

  return image.onMount(FADE_IN);
};

/**
 * Options of {@link PreviewImageSpent}.
 */
interface PreviewImageSpentOptions {
  /**
   * The props of the preview.
   */
  readonly props: typeof PreviewImageProps.Type;
}

/**
 * What a preview shows once its retries are spent: its fallback, or nothing for a blank one.
 */
const PreviewImageSpent = <Msg>(h: Html.H<Msg>, options: PreviewImageSpentOptions) => {
  const { props } = options;

  return Match.value(props.fallback).pipe(
    Match.when('blank', Function.constant(NOTHING)),
    Match.whenOr('icon', 'labelled', () => {
      return PreviewImageFallback(h, {
        props: {
          class: props.fallbackClass,
          isLabelled: props.fallback === 'labelled',
        },
      });
    }),
    Match.exhaustive,
  );
};

/**
 * A preview image. One that fails to load is tried again after a growing pause, while nothing is drawn, and once the
 * retries are spent shows its fallback: a crossed-out picture with or without "Preview unavailable", or nothing, as
 * its props ask.
 */
export const PreviewImage = Html.component({
  message: PreviewImageMessage,
  model: PreviewImageModel,
  name: 'PreviewImage',
  props: PreviewImageProps,
  restore: savedPreview,
}).make({
  init: () => {
    return PreviewImageModel.make({
      phase: 'loading',
      retries: 0,
    });
  },
  update: {
    CompletedWaitBeforeRetry: ($) => {
      return $.evolve({
        phase: 'loading',
        retries: Number.increment,
      });
    },
    ErroredImage: ($) => {
      return Option.match(retryDelay($.model.retries), {
        onNone: () => {
          return $.evolve({
            phase: 'failed',
          });
        },
        onSome: (pause) => {
          return $.evolve({
            phase: 'retrying',
          }).run(
            WaitBeforeRetry.make({
              pause: Duration.toMillis(pause),
            }),
          );
        },
      });
    },
    LoadedImage: ($) => {
      return $.evolve({
        phase: 'loaded',
      });
    },
  },
  view: (h, model) => {
    const { props } = h;

    return Match.value(model.phase).pipe(
      Match.whenOr('loaded', 'loading', (phase) => {
        return PreviewImagePicture(h, {
          props: {
            image: props,
            isLoaded: phase === 'loaded',
            retries: model.retries,
          },
        })
          .on('error', PreviewImageMessage.ErroredImage())
          .on('load', PreviewImageMessage.LoadedImage());
      }),
      Match.when('retrying', Function.constant(NOTHING)),
      Match.when('failed', () => {
        return PreviewImageSpent(h, {
          props,
        });
      }),
      Match.exhaustive,
    );
  },
});
