import { noSkeletonComponents } from '#src/app/lint/no-skeleton-components.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic of a declaration named for a skeleton.
 */
const skeletonError = (name: string) => {
  return {
    data: {
      name,
    },
    messageId: 'skeletonComponent',
  };
};

ruleTester.run('studio/no-skeleton-components', noSkeletonComponents, {
  invalid: [
    {
      code: 'export const ListingSkeleton = (h) => h.div;',
      errors: [skeletonError('ListingSkeleton')],
    },
    {
      code: 'function CardSkeleton(h) { return h.div; }',
      errors: [skeletonError('CardSkeleton')],
    },
    {
      code: 'class TileSkeleton {}',
      errors: [skeletonError('TileSkeleton')],
    },
  ],
  valid: ['export const Listing = (h) => h.div;', 'const skeletonless = 1;', "const label = 'Skeleton';"],
});
