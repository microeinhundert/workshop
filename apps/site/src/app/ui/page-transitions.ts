import { Effect } from 'effect';
import { defaultResolveFrame, type FrameCommit, type ResolveFrame, type ResolveFrameOptions } from 'remix/component';

import { TransitionSkipped } from '#src/app/ui/transition-skipped.ts';

/**
 * The media query of a reader who asked for less motion, whose pages change without a transition.
 */
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

/**
 * Whether a frame load moves the whole page to another address: a link, a form or Back/Forward on the top frame, as
 * opposed to a reload or a named frame updating on its own.
 */
const isPageNavigation = (options: ResolveFrameOptions | undefined) => {
  return options?.target === undefined && options?.navigationType !== undefined && options.navigationType !== 'reload';
};

/**
 * Whether the browser can animate a page change and the reader wants it to.
 */
const canAnimate = (signal: AbortSignal) => {
  return 'startViewTransition' in document && !matchMedia(REDUCED_MOTION).matches && !signal.aborted;
};

/**
 * Why a view transition did not play.
 */
const transitionSkipped = () => {
  return TransitionSkipped.make({
    message: 'The page transition was skipped.',
  });
};

/**
 * Waits for one promise of a view transition, which rejects when the transition is skipped.
 */
const transitionPhase = (phase: () => Promise<void>) => {
  return Effect.ignore(
    Effect.tryPromise({
      catch: transitionSkipped,
      try: phase,
    }),
  );
};

/**
 * Waits until a view transition has played or was skipped, skipping it when the navigation it animates is superseded.
 */
const settleTransition = (transition: ViewTransition) => {
  return Effect.all(
    [
      transitionPhase(() => {
        return transition.ready;
      }),
      transitionPhase(() => {
        return transition.finished;
      }),
    ],
    {
      concurrency: 'unbounded',
    },
  ).pipe(
    Effect.onInterrupt(() => {
      return Effect.sync(() => {
        transition.skipTransition();
      });
    }),
  );
};

/**
 * Renders a page change inside a same-document view transition, so the old page gives way to the new one rising into
 * place while the dock and the top bar, which carry their own transition names, stay in place. The navigation waits
 * only for the new page to render, not for the animation.
 */
const commitWithTransition: FrameCommit = (commitFrame, { signal }) => {
  if (!canAnimate(signal)) {
    return commitFrame();
  }

  const transition = document.startViewTransition(commitFrame);
  Effect.runFork(settleTransition(transition), {
    signal,
  });

  return transition.updateCallbackDone;
};

/**
 * Resolves Studio frames as Remix does by default, animating every page navigation with a view transition.
 */
export const resolveStudioFrame: ResolveFrame = (src, options) => {
  if (!isPageNavigation(options)) {
    return defaultResolveFrame(src, options);
  }

  return defaultResolveFrame(src, options, {
    commit: commitWithTransition,
  });
};
