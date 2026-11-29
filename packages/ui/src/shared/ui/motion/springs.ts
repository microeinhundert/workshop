import { LookupTable } from '@studio/effect-kit';

/**
 * A spring the Studio moves on: `snappy` for small, quick moves, `bouncy` for one that
 * overshoots a little, `smooth` for an element settling into place.
 */
export type SpringPreset = 'bouncy' | 'smooth' | 'snappy';

/**
 * A spring as a timing the Web Animations API and CSS read: how long it runs, in milliseconds, and its curve as a
 * `linear()` easing.
 */
export interface SpringTiming {
  readonly duration: number;
  readonly easing: string;
}

/**
 * The timing of each spring, sampled once from spring physics (SwiftUI's spring math, mass 1) until it settles:
 * `snappy` is SwiftUI's 200 ms spring with no bounce, `bouncy` its 400 ms with a bounce of 0.3, `smooth` its 400 ms with a
 * bounce of -0.3; sampled until they settle, they run 350, 550 and 1050 ms.
 * They are kept here as constants, so the Studio's motion computes no spring at run time.
 */
const SPRINGS = LookupTable.make({
  bouncy: {
    duration: 550,
    easing:
      'linear(0, 0.0022 0.8%, 0.0086 1.6%, 0.0321 3.1%, 0.0676 4.7%, 0.1124 6.3%, 0.1643 7.8%, 0.2211 9.4%, 0.3425 12.5%, 0.4654 15.6%, 0.5818 18.8%, 0.6868 21.9%, 0.7777 25%, 0.8534 28.1%, 0.9141 31.3%, 0.9609 34.4%, 0.9953 37.5%, 1.0192 40.6%, 1.0344 43.8%, 1.0427 46.9%, 1.0458 50%, 1.0421 56.3%, 1.0319 62.5%, 1.0114 75%, 1.0006 87.5%, 1)',
  },
  smooth: {
    duration: 1050,
    easing:
      'linear(0, 0.0074 0.8%, 0.0262 1.6%, 0.0528 2.3%, 0.0843 3.1%, 0.2282 6.3%, 0.2994 7.8%, 0.3663 9.4%, 0.4279 10.9%, 0.4842 12.5%, 0.5352 14.1%, 0.5814 15.6%, 0.6231 17.2%, 0.6607 18.8%, 0.725 21.9%, 0.7772 25%, 0.8195 28.1%, 0.8537 31.3%, 0.8815 34.4%, 0.904 37.5%, 0.937 43.8%, 0.9586 50%, 0.9728 56.3%, 0.9822 62.5%, 0.9923 75%, 1)',
  },
  snappy: {
    duration: 350,
    easing:
      'linear(0, 0.0132 1.6%, 0.0471 3.1%, 0.0949 4.7%, 0.1514 6.3%, 0.3993 12.5%, 0.5123 15.6%, 0.6104 18.8%, 0.6927 21.9%, 0.7601 25%, 0.8142 28.1%, 0.8572 31.3%, 0.8909 34.4%, 0.9171 37.5%, 0.9372 40.6%, 0.9527 43.8%, 0.9734 50%, 0.9852 56.3%, 0.9918 62.5%, 0.9976 75%, 1)',
  },
} satisfies { readonly [Key in SpringPreset]: SpringTiming });

/**
 * The media query of a person who asks to reduce motion; every motion is off under it.
 */
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

/**
 * The timing of a spring, for `element.animate`.
 */
const timing = (preset: SpringPreset) => {
  return LookupTable.get(SPRINGS, preset);
};

/**
 * A spring as CSS reads it after a property in a transition or an animation: its duration, then its easing.
 */
const css = (preset: SpringPreset) => {
  const { duration, easing } = LookupTable.get(SPRINGS, preset);

  return `${duration}ms ${easing}`;
};

/**
 * The spring timings the document root sets as `--spring-snappy`, `--spring-bouncy` and `--spring-smooth`, for the
 * stylesheets' transitions.
 */
const properties = () => {
  return {
    '--spring-bouncy': css('bouncy'),
    '--spring-smooth': css('smooth'),
    '--spring-snappy': css('snappy'),
  };
};

/**
 * The timing of a surface that leaves the screen, as the CSS `--motion-leave` sets it: 200 ms accelerating out, quicker
 * than every spring's run, so a close is never slower than its opening.
 */
const LEAVE: SpringTiming = {
  duration: 200,
  easing: 'cubic-bezier(0.32, 0, 0.67, 0)',
};

/**
 * The Studio's springs and the reduced-motion query every motion honours.
 */
export const Springs = {
  css,
  LEAVE,
  properties,
  REDUCED_MOTION,
  timing,
};
