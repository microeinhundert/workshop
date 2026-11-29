import { effectFnSpanName } from '#src/app/lint/effect-fn-span-name.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

ruleTester.run('studio/effect-fn-span-name', effectFnSpanName, {
  invalid: [
    {
      code: "import { Effect as Fx } from 'effect'; const writeRecord = Fx.fn('UserStorage.write')(function* () {});",
      errors: [
        {
          data: {
            name: 'writeRecord',
            span: 'UserStorage.write',
          },
          messageId: 'spanName',
        },
      ],
      name: 'an aliased import',
    },
    {
      code: "const writeRecord = Effect.fn('UserStorage.write')(function* () {});",
      errors: [
        {
          data: {
            name: 'writeRecord',
            span: 'UserStorage.write',
          },
          messageId: 'spanName',
        },
      ],
    },
    {
      code: "const loadComponent = Effect.fn('load')(function* () {});",
      errors: [
        {
          data: {
            name: 'loadComponent',
            span: 'load',
          },
          messageId: 'spanName',
        },
      ],
    },
    {
      code: "const bus = { publish: Effect.fn('DomainEvents.send')(function* () {}) };",
      errors: [
        {
          data: {
            name: 'publish',
            span: 'DomainEvents.send',
          },
          messageId: 'spanName',
        },
      ],
    },
    {
      code: "class Images { readonly download = Effect.fn('Images.fetch')({ self: this }, function* () {}); }",
      errors: [
        {
          data: {
            name: 'download',
            span: 'Images.fetch',
          },
          messageId: 'spanName',
        },
      ],
    },
  ],
  valid: [
    "const writeRecord = Effect.fn('UserStorage.writeRecord')(function* () {});",
    "const effectFunction = Effect.fn('effectFunction')(function* () {});",
    "const bus = { publish: Effect.fn('DomainEvents.publish')(function* () {}) };",
    "class Images { readonly download = Effect.fn('Images.download')({ self: this }, function* () {}); }",
    'const readRecord = Effect.fnUntraced(function* () {});',
    'const named = Effect.fn(spanName)(function* () {});',
    "const handlers = Array.map(tools, (tool) => { return Effect.fn('Tools.call')(function* () {}); });",
  ],
});
