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

/**
 * The import of the HTML component constructor.
 */
const HTML = "import { Html } from '@effect/ui/html';\n";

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
    {
      code: 'export const ListingSkeletonNoDeps = (h) => h.div;',
      errors: [skeletonError('ListingSkeletonNoDeps')],
      name: 'a stand-in built without its dependencies',
    },
    {
      code: 'const Tile = class TileSkeleton {};',
      errors: [skeletonError('TileSkeleton')],
      name: 'a named class expression',
    },
    {
      code: 'const TileSkeleton = class {};',
      errors: [skeletonError('TileSkeleton')],
      name: 'a binding of an anonymous class expression',
    },
    {
      code: 'export const CardSkeleton = function (h) { return h.div; };',
      errors: [skeletonError('CardSkeleton')],
      name: 'a binding of a function expression',
    },
    {
      code: `${HTML}export const CardSkeleton = Html.component(definition).make(behaviour);`,
      errors: [skeletonError('CardSkeleton')],
      name: 'a binding of a built component',
    },
    {
      code: `${HTML}export const Card = Html.component({ name: 'CardSkeleton' }).make(behaviour);`,
      errors: [skeletonError('CardSkeleton')],
      name: 'a component whose declared name ends in Skeleton',
    },
    {
      code: `${HTML}export const Card = Html.component({ name: 'CardSkeletonNoDeps' }).make(behaviour) as Component;`,
      errors: [skeletonError('CardSkeletonNoDeps')],
      name: 'a component whose declared name ends in SkeletonNoDeps',
    },
    {
      code: `${HTML}export const CardSkeleton = Html.component({ name: 'CardSkeleton' });`,
      errors: [skeletonError('CardSkeleton')],
      name: 'a binding whose declared name says it too reports once',
    },
    {
      code: `${HTML}export const CardSkeleton = Html.component({ name: 'CardSkeleton' }).make(behaviour);`,
      errors: [skeletonError('CardSkeleton')],
      name: 'a built binding whose declared name says it too reports once',
    },
    {
      code: `${HTML}export const FooSkeleton = Html.component({ name: 'BarSkeleton' });`,
      errors: [skeletonError('FooSkeleton')],
      name: 'a binding and a different declared name report the binding',
    },
  ],
  valid: [
    'export const Listing = (h) => h.div;',
    'const skeletonless = 1;',
    "const label = 'Skeleton';",
    "const htmlSkeleton = '<div>';",
    'const rowSkeleton = { height: 4 };',
    'const SkeletonCard = (h) => h.div;',
    `${HTML}export const Card = Html.component({ name: 'Card' }).make(behaviour);`,
    "const Html = { component: (definition) => definition };\nconst Card = Html.component({ name: 'CardSkeleton' });",
  ],
});
