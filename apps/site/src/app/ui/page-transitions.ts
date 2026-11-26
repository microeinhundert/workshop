import { enterPage } from '@studio/ui/lib/motion.ts';
import { Cause, Effect } from 'effect';
import { defaultResolveFrame, type FrameCommit, type ResolveFrame, type ResolveFrameOptions } from 'remix/component';

/**
 * The parts of a page that enter on a page change: everything in the main landmark but the page's head, which swaps
 * in place.
 */
const ENTERING_PARTS = '#main > :not(header)';

/**
 * Whether a frame load moves the whole page to another address: a link, a form or Back/Forward on the top frame, as
 * opposed to a reload or a named frame updating on its own.
 */
const isPageNavigation = (options: ResolveFrameOptions | undefined) => {
  return options?.target === undefined && options?.navigationType !== undefined && options.navigationType !== 'reload';
};

/**
 * Renders a page change and lets the new page rise into place, while the dock and the head stay put. The page is
 * animated as it stands, without a view transition, whose snapshot of it would drop the blur behind its glass.
 */
const commitWithEntrance: FrameCommit = (commitFrame, { signal }) => {
  const entrance = Effect.andThen(
    Effect.tryPromise({
      catch: Cause.die,
      try: commitFrame,
    }).pipe(Effect.catch(Effect.failCause)),
    Effect.sync(() => {
      enterPage(document.querySelectorAll(ENTERING_PARTS));
    }),
  );

  return Effect.runPromise(entrance, {
    signal,
  });
};

/**
 * Resolves Studio frames as Remix does by default, animating every page navigation.
 */
export const resolveStudioFrame: ResolveFrame = (src, options) => {
  if (!isPageNavigation(options)) {
    return defaultResolveFrame(src, options);
  }

  return defaultResolveFrame(src, options, {
    commit: commitWithEntrance,
  });
};
