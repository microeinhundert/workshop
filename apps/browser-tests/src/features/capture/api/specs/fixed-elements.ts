import type { Page } from '@playwright/test';
import { Effect, Function } from 'effect';

import { attempt } from '#src/features/capture/api/capture-files.ts';
import { pinFixedElementsToPageEnd, PINNED_ATTRIBUTE, unpinFixedElements } from '#src/features/capture/api/specs/in-page.ts';

/**
 * Runs `shoot` with the elements fixed to the bottom of the viewport (the dock) at the end of the page, where a person
 * scrolled to the bottom sees them, instead of over the first viewport, where a full-page screenshot would draw them;
 * puts them back afterwards, whether `shoot` succeeds or fails.
 */
export const withFixedAtPageEnd = (page: Page) => {
  return <Success, Failure, Requirements>(shoot: Effect.Effect<Success, Failure, Requirements>) => {
    return Effect.acquireUseRelease(
      attempt('move the fixed elements to the end of the page', () => {
        return page.evaluate(pinFixedElementsToPageEnd, PINNED_ATTRIBUTE);
      }),
      Function.constant(shoot),
      () => {
        return attempt('put the fixed elements back', () => {
          return page.evaluate(unpinFixedElements, PINNED_ATTRIBUTE);
        }).pipe(
          Effect.tapError(({ _tag }) => {
            return Effect.logWarning('fixed_elements_unpin_failed').pipe(
              Effect.annotateLogs({
                failure: _tag,
              }),
            );
          }),
          Effect.ignore,
        );
      },
    );
  };
};
