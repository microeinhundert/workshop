import { Array } from 'effect';

import type { ReferenceSession } from '#src/features/reference/model/reference-browser-port.ts';

/**
 * Chrome's switches that draw WebGL on the Mac's GPU through ANGLE on Metal, as Chrome does for a person by default,
 * also where the GPU is on Chrome's block list.
 */
const GPU_SWITCHES = ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'];

/**
 * Chrome's switches that keep a window drawing at its full rate when it is hidden or not in front.
 */
const KEEP_AWAKE_SWITCHES = ['--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'];

/**
 * Chrome's switches that draw frames as fast as the page can, past the display's refresh rate: the interval between
 * animation frames is then the frame's own time.
 */
const UNCAPPED_SWITCHES = ['--disable-frame-rate-limit', '--disable-gpu-vsync'];

/**
 * How much taller a window is than its viewport: the title and tab bars of a headed window.
 */
const WINDOW_BARS = 140;

/**
 * Chrome's switches for the extra ones a session asks for: none where it does not draw uncapped.
 */
const uncappedSwitches = (session: ReferenceSession) => {
  if (!session.uncapped) {
    return Array.empty<string>();
  }

  return UNCAPPED_SWITCHES;
};

/**
 * The command-line switches of Chrome for a session: the GPU, the keep-awake ones, the uncapped ones where it asks for
 * them, and a window that fits the viewport.
 */
export const chromeSwitches = (session: ReferenceSession) => {
  return [...GPU_SWITCHES, ...KEEP_AWAKE_SWITCHES, ...uncappedSwitches(session), `--window-size=${session.resolution.width},${session.resolution.height + WINDOW_BARS}`];
};
