import { Mount, type View } from '@effect/ui';
import type { Html } from '@effect/ui/html';
import { ChevronLeftIcon } from '@microeinhundert/studio-icons/shared/ui/chevron-left.ts';
import { ChevronRightIcon } from '@microeinhundert/studio-icons/shared/ui/chevron-right.ts';
import { Array, Function, Option, Schema } from 'effect';

import { IconButtonLink } from '#src/shared/ui/icon-button/icon-button.ts';
import { Slides } from '#src/shared/ui/snap-strip/follow-slides.ts';
import { STEP_ATTRIBUTE } from '#src/shared/ui/snap-strip/slide-steps.ts';

import styles from '#src/shared/ui/snap-strip/snap-strip.module.css';

/**
 * The id of a slide's element, which its neighbours' arrows link to.
 */
export const SlideIdSchema = Schema.NonEmptyString.pipe(Schema.brand('SlideId'));

/**
 * The id of a slide's element, as {@link SlideIdSchema} reads it.
 */
export type SlideId = typeof SlideIdSchema.Type;

/**
 * Props of {@link SnapStrip}: the carousel's name, the ids of its slides in order, the slide it opens at, which also
 * sends it to a slide from outside, the slide it shows, which the caller keeps from `onShow`, and the names of its
 * arrows.
 */
export interface SnapStripProps {
  readonly label: string;
  readonly nextLabel: string;
  readonly previousLabel: string;
  readonly shown: number;
  readonly slides: readonly SlideId[];
  /**
   * The slide the strip's mount scrolls to: a fresh mount opens the strip at it at once, and a new value sends the
   * strip there, unless it shows that slide already. The same value again does nothing, so to send the strip back to a
   * slide the person has since swiped away from, keep `start` at `shown` from `onShow` and then set the target.
   */
  readonly start: number;
}

/**
 * Props of {@link SnapStripArrow}: its label, its direction and the slide it steps to.
 */
interface SnapStripArrowProps {
  readonly label: string;
  readonly step: -1 | 1;
  readonly target: Option.Option<SlideId>;
}

/**
 * Options of {@link SnapStripArrow}.
 */
interface SnapStripArrowOptions {
  /**
   * The props of the arrow.
   */
  readonly props: SnapStripArrowProps;
}

/**
 * The arrow that steps the strip one slide back or on: a link to the neighbouring slide, which the carousel scrolls to
 * in place once the page runs, or nothing at the strip's end.
 */
const SnapStripArrow = <Msg>(h: Html.H<Msg>, options: SnapStripArrowOptions) => {
  const { label, step, target } = options.props;

  return Option.match(target, {
    onNone: Function.constant([]),
    onSome: (id) => {
      return IconButtonLink(h, {
        props: {
          href: `#${id}`,
          label,
          size: 'large',
        },
      })
        .attr(STEP_ATTRIBUTE, `${step}`)
        .class(step < 0 ? styles.previous : styles.next)
        .children(step < 0 ? ChevronLeftIcon(h) : ChevronRightIcon(h));
    },
  });
};

/**
 * Props of {@link SnapStripTrack}: the carousel's name.
 */
interface SnapStripTrackProps {
  readonly label: string;
}

/**
 * Options of {@link SnapStripTrack}.
 */
interface SnapStripTrackOptions {
  /**
   * The props of the track.
   */
  readonly props: SnapStripTrackProps;
}

/**
 * The scroll-snap strip the slides sit on, named and announced as a carousel, and focusable, so the arrow keys move it.
 */
const SnapStripTrack = <Msg>(h: Html.H<Msg>, options: SnapStripTrackOptions) => {
  const { label } = options.props;

  return h.div
    .attrs({
      'aria-label': label,
      'aria-roledescription': 'carousel',
      tabindex: '0',
    })
    .class(styles.strip);
};

/**
 * Options of {@link SnapStrip}: the message a shown slide sends, its props and its view.
 */
export interface SnapStripOptions<Msg, Content extends View.Children<Msg>> {
  readonly onShow: (index: number) => Msg;
  readonly props: SnapStripProps;
  readonly view: Content;
}

/**
 * A carousel of whole-width slides on a horizontal strip that snaps to one slide at a time, as the APG carousel
 * pattern has it: a swipe, a trackpad scroll, the left and right arrow keys on the focused strip, or an arrow at
 * either side moves it to the neighbouring slide. It opens at `start` and reports each slide brought into view
 * through `onShow`. Its arrows stay in place while the slides move under them, and are hidden on a screen without a
 * pointer. The caller draws the slides with {@link SnapStripSlide}.
 */
export const SnapStrip = <Msg, Content extends View.Children<Msg>>(h: Html.H<Msg>, options: SnapStripOptions<Msg, Content>) => {
  const { nextLabel, previousLabel, shown, slides, start } = options.props;

  return h.div
    .class(styles.carousel)
    .onMount(
      Slides.FollowSlides({
        start,
      }).pipe(Mount.map(options.onShow)),
    )
    .children(
      SnapStripTrack(h, {
        props: options.props,
      }).children(options.view),
      SnapStripArrow(h, {
        props: {
          label: previousLabel,
          step: -1,
          target: Array.get(slides, shown - 1),
        },
      }),
      SnapStripArrow(h, {
        props: {
          label: nextLabel,
          step: 1,
          target: Array.get(slides, shown + 1),
        },
      }),
    );
};

/**
 * Props of {@link SnapStripSlide}: its id, which its neighbours' arrows link to, and its name, such as the slide's
 * title and its place among the others ("Summer, 2 of 5").
 */
export interface SnapStripSlideProps {
  readonly id: SlideId;
  readonly label: string;
}

/**
 * Options of {@link SnapStripSlide}.
 */
export interface SnapStripSlideOptions {
  /**
   * The props of the slide.
   */
  readonly props: SnapStripSlideProps;
}

/**
 * One slide of a {@link SnapStrip}, as wide and tall as the strip; the caller chains its content and the class that
 * lays it out.
 */
export const SnapStripSlide = <Msg>(h: Html.H<Msg>, options: SnapStripSlideOptions) => {
  return h.section
    .attrs({
      'aria-label': options.props.label,
      'aria-roledescription': 'slide',
      id: options.props.id,
    })
    .class(styles.slide);
};
