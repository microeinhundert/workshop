import { Duration } from 'effect';

/**
 * The viewports every page and state is captured at, by width: a phone, a tablet upright, a tablet on its side, a
 * laptop and a desktop, each at a common height. A screenshot is of the full page, whatever the height.
 */
export const CAPTURE_VIEWPORTS = [
  {
    height: 844,
    width: 390,
  },
  {
    height: 1024,
    width: 768,
  },
  {
    height: 768,
    width: 1024,
  },
  {
    height: 800,
    width: 1280,
  },
  {
    height: 900,
    width: 1600,
  },
];

/**
 * The viewport the Web Vitals and the interactions are measured at: the laptop of `CAPTURE_VIEWPORTS`.
 */
export const MEASURE_VIEWPORT = {
  height: 800,
  width: 1280,
};

/**
 * How many times a page is loaded for the median of its Web Vitals.
 */
export const MEASURED_LOADS = 3;

/**
 * How long a page is left after it loaded or after an interaction, so late paints, shifts and events are observed.
 */
export const SETTLE_TIME = Duration.millis(1000);

/**
 * How long a page is left after it was resized, so its layout follows the new viewport.
 */
export const RESIZE_TIME = Duration.millis(300);

/**
 * How long a capture spec may take: every page loads several times and is taken at every width.
 */
export const CAPTURE_TIMEOUT = Duration.minutes(5);
