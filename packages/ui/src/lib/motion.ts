import { animateEntrance, animateExit, animateLayout, prefersReducedMotion, spring, type SpringPreset } from '@remix-run/ui/animation';
import { Array } from 'effect';

/**
 * How far, in pixels, an element rises into place as it enters.
 */
const RISE_DISTANCE = 12;

/**
 * How small an element shrinks, as a share of its size, as it leaves.
 */
const LEAVE_SCALE = 0.94;

/**
 * The spring timings of Remix's presets as custom properties of the document root, each a `<duration> linear(…)`
 * pair a stylesheet's transition or animation names after its property: `--spring-snappy` for colours and small state
 * changes, `--spring-bouncy` for presses and hovers that scale, `--spring-smooth` for anything that travels.
 */
export const SPRING_PROPERTIES = {
  '--spring-bouncy': spring('bouncy').toString(),
  '--spring-smooth': spring('smooth').toString(),
  '--spring-snappy': spring('snappy').toString(),
};

/**
 * The duration and easing of a Remix spring preset, as an animation mixin takes them.
 */
const springTiming = (preset: SpringPreset) => {
  const { duration, easing } = spring(preset);

  return {
    duration,
    easing,
  };
};

/**
 * The given animation, or none when the person asked their system to reduce motion; the stylesheets drop their own
 * transitions for the same preference.
 */
const unlessReducedMotion = <Config>(config: Config) => {
  if (prefersReducedMotion()) {
    return false;
  }

  return config;
};

/**
 * A part of a page that can play an entrance, as every element can.
 */
interface EnteringPart {
  readonly animate: (keyframes: PropertyIndexedKeyframes, timing: KeyframeAnimationOptions) => void;
}

/**
 * Fades the parts of a newly shown page in and lifts them into place on a smooth spring. It animates the elements
 * themselves, so the glass on them keeps blurring what lies beneath.
 */
export const enterPage = (parts: Iterable<EnteringPart>) => {
  if (prefersReducedMotion()) {
    return;
  }

  Array.forEach(parts, (part) => {
    part.animate(
      {
        opacity: [0, 1],
        transform: [`translateY(${RISE_DISTANCE}px)`, 'none'],
      },
      springTiming('smooth'),
    );
  });
};

/**
 * Mixin that fades its host in and lifts it into place on a smooth spring whenever it is inserted after the first
 * render: an empty state that takes the place of a list, a tile or folder a filter brings back.
 */
export const riseIn = () => {
  return animateEntrance(
    unlessReducedMotion({
      ...springTiming('smooth'),
      initial: false,
      opacity: 0,
      transform: `translateY(${RISE_DISTANCE}px)`,
    }),
  );
};

/**
 * Mixin that fades its host in and lowers it into place on a smooth spring whenever it is inserted, for a notice that
 * arrives at the top of the screen.
 */
export const dropIn = () => {
  return animateEntrance(
    unlessReducedMotion({
      ...springTiming('smooth'),
      opacity: 0,
      transform: `translateY(-${RISE_DISTANCE}px)`,
    }),
  );
};

/**
 * Mixin that fades its host in on a smooth spring whenever it is inserted after the first render, for content that
 * takes the place of other content in the same frame, such as a preview's fallback or a preview tried again.
 */
export const fadeIn = () => {
  return animateEntrance(
    unlessReducedMotion({
      ...springTiming('smooth'),
      initial: false,
      opacity: 0,
    }),
  );
};

/**
 * Mixin that keeps its host on screen as it is removed, shrinking and fading it out on a snappy spring.
 */
export const shrinkOut = () => {
  return animateExit(
    unlessReducedMotion({
      ...springTiming('snappy'),
      opacity: 0,
      transform: `scale(${LEAVE_SCALE})`,
    }),
  );
};

/**
 * Mixin that glides its host from where it was to where a render moved it on a smooth spring, as when neighbours of a
 * keyed list item come or go; its size jumps, so its content never stretches.
 */
export const reflow = () => {
  return animateLayout(
    unlessReducedMotion({
      ...springTiming('smooth'),
      size: false,
    }),
  );
};
