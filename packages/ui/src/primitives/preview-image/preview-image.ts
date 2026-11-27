import { Command, Component, Mount, UiSchema, View } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { ImageOffIcon } from '@studio/icons/views/image-off.ts';
import { Duration, Effect, Match, Option, Schema } from 'effect';

import { Motion } from '#src/primitives/motion/motion.ts';
import { retryDelay } from '#src/primitives/preview-image/retry-delay.ts';

import styles from '#src/primitives/preview-image/preview-image.module.css';

/**
 * What a preview shows in place of its image once it could not be loaded: a crossed-out picture over "Preview
 * unavailable" for an image a person looks at (`labelled`), the picture alone for a small decorative image beside its
 * own label (`icon`), or nothing for a blurred backdrop (`blank`).
 */
const PreviewFallbackSchema = Schema.Literals(['blank', 'icon', 'labelled']);

/**
 * How soon a preview is wanted: the main picture first (`main`), a visible one at once (`visible`), a deferred one as
 * it comes near the screen (`deferred`).
 */
const PreviewPrioritySchema = Schema.Literals(['deferred', 'main', 'visible']);

/**
 * How soon a preview is wanted, as {@link PreviewPrioritySchema} reads it.
 */
export type PreviewPriority = typeof PreviewPrioritySchema.Type;

/**
 * Props of {@link PreviewImage}: the preview's address, its renderings (`srcset`) and the widths it is drawn at, its
 * text and class, what it shows once it could not be loaded, the class that places that fallback when it should not
 * simply fill the image's frame, and how soon it is wanted: deferred unless named otherwise.
 */
const PreviewImagePropsSchema = Schema.Struct({
  alt: Schema.String,
  class: Schema.String,
  fallback: PreviewFallbackSchema,
  fallbackClass: Schema.optional(Schema.String),
  priority: Schema.optional(PreviewPrioritySchema),
  sizes: Schema.String,
  src: Schema.String,
  srcset: Schema.String,
});

/**
 * Props of {@link PreviewImage}, as {@link PreviewImagePropsSchema} reads them.
 */
export type PreviewImageProps = typeof PreviewImagePropsSchema.Type;

/**
 * What a preview hears: its image failed to load, or the pause before trying it again ran out.
 */
export const PreviewImageMessage = UiSchema.TaggedEnum({
  CompletedWaitBeforeRetry: {},
  ErroredImage: {},
});

/**
 * Where a preview is: loading or showing its image (`loading`), pausing before it tries again (`retrying`), or out of
 * retries (`failed`), with how many retries it has made.
 */
const PreviewImageModelSchema = Schema.Struct({
  phase: Schema.Literals(['failed', 'loading', 'retrying']),
  retries: Schema.Finite,
});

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
 * The loading attributes of each priority: the main picture is fetched first, a visible one at once, a deferred one as
 * it comes near the screen.
 */
const LOADING: Readonly<Record<PreviewPriority, Readonly<Record<'fetchpriority' | 'loading', string>>>> = {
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
};

/**
 * Fades its element in, for content that takes the place of other content in the same frame: a preview's fallback, or
 * a preview tried again.
 */
const FADE_IN = Motion.Animate({
  enter: 'fade',
  isLeaving: false,
  layout: '',
}).pipe(
  Mount.map(() => {
    return Component.noop;
  }),
);

/**
 * What a preview draws while it pauses before a retry, or once a blank one is out of retries: an empty text.
 */
const NOTHING = View.text('');

/**
 * The fallback of a preview that could not be loaded: a crossed-out picture on a dim red ground, over "Preview
 * unavailable" when labelled. The picture alone is decorative, since an image drawn that small sits beside its label.
 */
export const PreviewImageFallback = <Msg>(
  h: Html.H<Msg>,
  options: {
    readonly props: {
      readonly class: string | undefined;
      readonly isLabelled: boolean;
    };
  },
) => {
  const { class: placement, isLabelled } = options.props;

  return h.span
    .attrs({
      'aria-hidden': isLabelled ? undefined : 'true',
      'data-fallback': isLabelled ? 'labelled' : 'icon',
    })
    .class(styles.unavailable, placement)
    .onMount(FADE_IN)
    .children(ImageOffIcon(h), isLabelled ? h.span.class(styles.label).children('Preview unavailable') : []);
};

/**
 * The image of a preview on its `retries`th try, a new element each time, so the browser fetches it again; one tried
 * again fades in.
 */
const Picture = <Msg>(h: Html.H<Msg>, retries: number, props: PreviewImageProps) => {
  const image = h.img
    .key(`${retries}`)
    .attrs({
      alt: props.alt,
      decoding: 'async',
      draggable: 'false',
      sizes: props.sizes,
      src: props.src,
      srcset: props.srcset,
      ...LOADING[props.priority ?? 'deferred'],
    })
    .class(props.class);

  if (retries === 0) {
    return image;
  }

  return image.onMount(FADE_IN);
};

/**
 * What a preview shows once its retries are spent: its fallback, or nothing for a blank one.
 */
const Fallback = <Msg>(h: Html.H<Msg>, props: PreviewImageProps) => {
  return Match.value(props.fallback).pipe(
    Match.when('blank', () => {
      return NOTHING;
    }),
    Match.orElse(() => {
      return PreviewImageFallback(h, {
        props: {
          class: props.fallbackClass,
          isLabelled: props.fallback === 'labelled',
        },
      });
    }),
  );
};

/**
 * A preview image. One that fails to load is tried again after a growing pause, while nothing is drawn, and once the
 * retries are spent shows its fallback: a crossed-out picture with or without "Preview unavailable", or nothing, as
 * its props ask.
 */
export const PreviewImage = Html.component({
  message: PreviewImageMessage,
  model: PreviewImageModelSchema,
  name: 'PreviewImage',
  props: PreviewImagePropsSchema,
}).make({
  init: () => {
    return PreviewImageModelSchema.make({
      phase: 'loading',
      retries: 0,
    });
  },
  update: {
    CompletedWaitBeforeRetry: ($) => {
      return $.evolve({
        phase: 'loading',
        retries: (retries) => {
          return retries + 1;
        },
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
  },
  view: (h, model) => {
    const { props } = h;

    return Match.value(model.phase).pipe(
      Match.when('loading', () => {
        return Picture(h, model.retries, props).on('error', PreviewImageMessage.ErroredImage());
      }),
      Match.when('retrying', () => {
        return NOTHING;
      }),
      Match.orElse(() => {
        return Fallback(h, props);
      }),
    );
  },
});
