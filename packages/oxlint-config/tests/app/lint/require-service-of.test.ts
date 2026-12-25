import { requireServiceOf } from '#src/app/lint/require-service-of.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'serviceOf',
};

ruleTester.run('house/require-service-of', requireServiceOf, {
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
      code: "import { FileSystem } from 'effect'; const failing = (fileSystem: FileSystem.FileSystem): FileSystem.FileSystem => { return { ...fileSystem, remove }; };",
      errors: [
        {
          message: 'Wrap this service value in `Service.of({ … })`, so it is checked against the shape of the service it implements.',
        },
      ],
      name: 'a function that returns a service of Effect as a literal',
    },
    {
      code: "import type { Path } from 'effect'; function posix(): Path.Path { if (cached) { return known; } return { join, sep: '/' }; }",
      errors: [ERROR],
      name: 'a function declaration with a type-only import',
    },
    {
      code: "import type { HttpClient } from 'effect/http'; const offline = (): HttpClient.HttpClient => ({ execute });",
      errors: [ERROR],
      name: 'a service of a subpath, from an expression body',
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
    {
      code: 'const layer = Layer.effect(UserData, Effect.gen(function* () { const ports = yield* Effect.context<UserPorts>(); return { open: () => Effect.succeed(ports) }; }));',
      errors: [ERROR],
      name: 'a generator of Layer.effect that returns a literal',
    },
    {
      code: 'const layer = Layer.succeed(DraftAccess)({ composition });',
      errors: [ERROR],
      name: 'a curried constructor',
    },
    {
      code: 'const layer = Layer.succeed(DraftAccess, { composition } satisfies DraftAccessShape);',
      errors: [ERROR],
      name: 'a literal inside satisfies',
    },
    {
      code: 'const layer = Layer.sync(Viewer, () => { const origin = read(); return { origin, userId }; });',
      errors: [ERROR],
      name: 'a thunk that returns a literal after other statements',
    },
  ],
  valid: [
    {
      code: "import { FileSystem } from 'effect'; const failing = (fileSystem: FileSystem.FileSystem): FileSystem.FileSystem => { return FileSystem.FileSystem.of({ ...fileSystem, remove }); };",
      name: 'a function that wraps the literal it returns',
    },
    {
      code: "import { FileSystem } from 'effect'; const size = (): FileSystem.File.Info => ({ size });",
      name: 'a type of the module that is no service',
    },
    {
      code: "import type { FileSystem } from './file-system.ts'; const own = (): FileSystem.FileSystem => ({ read });",
      name: 'a type of another module by the same name',
    },
    'const layer = Layer.succeed(DraftAccess, DraftAccess.of({ composition }));',
    'const context = Context.make(Viewer, Viewer.of({ origin, userId }));',
    'const program = Effect.provideService(effect, Viewer, viewer);',
    'const layer = Layer.succeed(Clock.Clock, clock);',
    'const layer = Layer.sync(PreviewImages, () => { return new ImagePreviewRenderer(); });',
    'const layer = Layer.sync(Viewer, () => { return Viewer.of({ origin, userId }); });',
    'const layer = Layer.effect(UserData, Effect.gen(function* () { const ports = yield* Effect.context<UserPorts>(); return UserData.of({ open: () => Effect.succeed(ports) }); }));',
    'const layer = Layer.effect(UserData, Effect.succeed(user));',
    'const layer = Layer.succeed(DraftAccess)(DraftAccess.of({ composition }));',
    'const merged = Layer.mergeAll(first, second);',
    'const provided = Effect.provide(effect, { layer });',
  ],
});
