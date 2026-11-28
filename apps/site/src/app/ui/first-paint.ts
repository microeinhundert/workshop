import { Duration, Effect } from 'effect';

/**
 * Schedules a callback for the browser's next frame and returns the function that cancels it, such as
 * `requestAnimationFrame`.
 */
export type FrameSchedule = (resume: () => void) => () => void;

/**
 * How long to wait for a frame before going on without one: a browser sends no frames to a hidden tab, which would
 * otherwise never hydrate.
 */
const FRAME_FALLBACK = Duration.millis(100);

/**
 * A sleep that posts a timer task after the frame callback, so the frame's rendering finishes before hydration starts.
 * A sleep of 0 would post one too in a browser (the scheduler's `setImmediate` falls back to `setTimeout`); 1 ms keeps
 * the wait visible under `TestClock`.
 */
const NEXT_TASK = Duration.millis(1);

/**
 * Waits for the next frame, and cancels it when the wait is interrupted.
 */
const nextFrame = (schedule: FrameSchedule) => {
  return Effect.callback<void>((resume) => {
    const cancel = schedule(() => {
      resume(Effect.void);
    });

    return Effect.sync(cancel);
  });
};

/**
 * Waits until the browser has painted the server's HTML: the next frame, or the fallback for a tab that gets none,
 * and then a timer task after it, by which the frame has been presented. Compiling the app before that would hold the
 * first paint back by the length of the compile.
 */
export const afterFirstPaint = (schedule: FrameSchedule) => {
  return nextFrame(schedule).pipe(Effect.timeoutOption(FRAME_FALLBACK), Effect.andThen(Effect.sleep(NEXT_TASK)));
};

/**
 * The browser's frame schedule, `requestAnimationFrame`.
 */
export const browserFrames: FrameSchedule = (resume) => {
  const frame = requestAnimationFrame(resume);

  return () => {
    cancelAnimationFrame(frame);
  };
};
