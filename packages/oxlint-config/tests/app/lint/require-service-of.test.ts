import { requireServiceOf } from '#src/app/lint/require-service-of.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'serviceOf',
};

ruleTester.run('studio/require-service-of', requireServiceOf, {
  invalid: [
    {
      code: "import { Layer as L } from 'effect'; const layer = L.succeed(DraftAccess, { composition });",
      errors: [ERROR],
      name: 'an aliased import',
    },
    {
      code: 'const layer = Layer.succeed(DraftAccess, { composition });',
      errors: [ERROR],
    },
    {
      code: 'const context = Context.make(Viewer, { origin, userId });',
      errors: [ERROR],
    },
    {
      code: 'const context = base.pipe(Context.add(Viewer, { origin, userId }));',
      errors: [ERROR],
    },
    {
      code: 'const context = Context.add(base, Viewer, { origin, userId });',
      errors: [ERROR],
    },
    {
      code: 'const program = Effect.provideService(effect, Viewer, { origin, userId });',
      errors: [ERROR],
    },
    {
      code: 'const program = effect.pipe(Effect.provideService(Viewer, { origin, userId }));',
      errors: [ERROR],
    },
    {
      code: 'const layer = Layer.sync(Viewer, () => { return { origin, userId }; });',
      errors: [ERROR],
    },
  ],
  valid: [
    'const layer = Layer.succeed(DraftAccess, DraftAccess.of({ composition }));',
    'const context = Context.make(Viewer, Viewer.of({ origin, userId }));',
    'const program = Effect.provideService(effect, Viewer, viewer);',
    'const layer = Layer.succeed(Clock.Clock, clock);',
    'const layer = Layer.sync(PreviewImages, () => { return new ImagePreviewRenderer(); });',
    'const layer = Layer.sync(Viewer, () => { return Viewer.of({ origin, userId }); });',
    'const merged = Layer.mergeAll(first, second);',
    'const provided = Effect.provide(effect, { layer });',
  ],
});
